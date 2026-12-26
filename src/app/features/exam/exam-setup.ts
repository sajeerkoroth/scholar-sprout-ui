import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { catchError, forkJoin, map, of, switchMap, timeout } from 'rxjs';
import { BookService, ChildBook } from '../../core/api/book.service';
import { Chapter, ExamSeason, ExamSeasonInput, ExamService, ExamSubjectName } from '../../core/api/exam.service';
import { ChildSummary, FamilyService } from '../../core/api/family.service';
import { bookKey, booksOf, childLabel, examToday, failText } from './exam-text';

/** Phase 1 has Maths chapters only; other subjects of a season are kept as they are. */
const SUBJECT: ExamSubjectName = 'MATHS';

/** The saved school book only sets where the page starts, so the page does not wait longer than this for it. */
const BOOK_WAIT_MS = 4000;

type ChapterChoice = Pick<Chapter, 'code' | 'publisher' | 'book' | 'number' | 'title' | 'sourceUrl'>;

/**
 * A parent sets up a child's exam season, or changes the active one (docs#65): name, date, textbook and chapters. Creating
 * one turns exam mode on. The API checks the rules (dates, chapters, one active season).
 */
@Component({
  selector: 'app-exam-setup',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink],
  templateUrl: './exam-setup.html',
  styleUrl: './parent.scss',
})
export class ExamSetup implements OnInit {
  private readonly api = inject(ExamService);
  private readonly family = inject(FamilyService);
  private readonly bookApi = inject(BookService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly childId = inject(ActivatedRoute).snapshot.paramMap.get('childId')!;
  protected readonly childLabel = childLabel;
  protected readonly today = examToday();

  protected readonly child = signal<ChildSummary | null>(null);
  /** The active season being changed; null when a new one is set up. */
  protected readonly season = signal<ExamSeason | null>(null);
  /** Chapters of every textbook of the grade, then those of the active season that are no longer listed. */
  private readonly all = signal<ChapterChoice[]>([]);
  /** Key of the textbook the school uses. The season's chapters say which it is, so it is not saved on its own. */
  protected readonly book = signal('');
  protected readonly books = computed(() => booksOf(this.all()));
  protected readonly chapters = computed(() => this.all().filter((c) => bookKey(c) === this.book()));
  protected readonly name = signal('');
  protected readonly date = signal('');
  /** What the date field starts with. Writing `date` back would clear a date that is half typed. */
  protected readonly loadedDate = signal('');
  /** Ticks in every book, so going back to a book finds them again; only `picked` counts and is saved. */
  protected readonly chosen = signal<ReadonlySet<string>>(new Set());
  protected readonly picked = computed(() => this.chapters().map((c) => c.code).filter((c) => this.chosen().has(c)));
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);

  protected readonly allChosen = computed(() => this.picked().length === this.chapters().length);
  protected readonly complete = computed(() => !!this.name().trim() && !!this.date() && this.picked().length > 0);

  ngOnInit() {
    this.load();
  }

  protected load() {
    this.error.set(null);
    this.family.listMyChildren().pipe(
      map((kids) => kids.find((k) => k.id === this.childId) ?? null),
      switchMap((kid) => kid
        ? forkJoin({ kid: of(kid), exams: this.api.getSeasons(kid.id), current: this.api.listChapters(kid.grade, SUBJECT),
            books: this.bookApi.ofChild(kid.id).pipe(timeout(BOOK_WAIT_MS), catchError(() => of<ChildBook[]>([]))) })
        : of(null)),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe({
      next: (r) => {
        if (!r) {
          this.router.navigateByUrl('/');
          return;
        }
        const season = r.exams.seasons.find((s) => s.status === 'ACTIVE') ?? null;
        const subject = season?.subjects.find((s) => s.subject === SUBJECT);
        // A chapter retired since it was chosen is no longer listed, but may stay in the season with its book.
        const kept = (subject?.chapters ?? []).filter((c) => !r.current.some((x) => x.code === c.code));
        this.all.set([...r.current, ...kept]);
        this.book.set(this.startBook(r.exams.seasons, season, r.books.find((b) => b.subject === SUBJECT)));
        this.season.set(season);
        this.name.set(season?.name ?? '');
        this.date.set(subject?.examDate ?? '');
        this.loadedDate.set(this.date());
        this.chosen.set(new Set(subject?.chapters.map((c) => c.code)));
        this.child.set(r.kid);
      },
      error: (e) => this.fail(e.status),
    });
  }

  protected text(event: Event) {
    return (event.target as HTMLInputElement).value;
  }

  protected toggle(code: string) {
    const next = new Set(this.chosen());
    if (!next.delete(code)) next.add(code);
    this.chosen.set(next);
  }

  protected toggleAll() {
    const next = new Set(this.chosen());
    const all = this.allChosen();
    this.chapters().forEach((c) => all ? next.delete(c.code) : next.add(c.code));
    this.chosen.set(next);
  }

  protected save(event: Event) {
    event.preventDefault();
    if (!this.complete() || this.saving()) return;
    const season = this.season();
    const input: ExamSeasonInput = {
      name: this.name().trim(),
      subjects: [
        ...(season?.subjects ?? []).filter((s) => s.subject !== SUBJECT).map((s) => ({
          subject: s.subject, examDate: s.examDate, chapterCodes: s.chapters.map((c) => c.code),
        })),
        {
          subject: SUBJECT,
          examDate: this.date(),
          chapterCodes: this.picked(),
        },
      ],
    };
    this.saving.set(true);
    this.error.set(null);
    (season ? this.api.update(this.childId, season.id, input) : this.api.create(this.childId, input))
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => this.router.navigate(['/exam', this.childId]),
        error: (e) => {
          this.saving.set(false);
          this.fail(e.status);
        },
      });
  }

  /**
   * The book of the active season, else the child's school book (docs#119), else that of the latest season or one by the
   * same publisher in a new grade; else the first.
   */
  private startBook(seasons: ExamSeason[], active: ExamSeason | null, school?: ChildBook) {
    const books = this.books();
    const own = !active?.subjects.some((s) => s.subject === SUBJECT && s.chapters.length) && school
      && books.find((b) => b.key === bookKey(school));
    if (own) return own.key;
    const before = [...(active ? [active] : []), ...seasons]
      .flatMap((s) => s.subjects).filter((s) => s.subject === SUBJECT).flatMap((s) => s.chapters)[0];
    return ((before && (books.find((b) => b.key === bookKey(before)) ?? books.find((b) => b.publisher === before.publisher)))
      ?? books[0])?.key ?? '';
  }

  private fail(status: number) {
    if ([401, 403, 404].includes(status)) {
      this.router.navigateByUrl('/');
    } else if (status === 400) {
      this.error.set('Please check the exam date: from today up to two years ahead. If it is right, the chapters may have changed: go back and open this page again.');
    } else if (status === 409) {
      this.error.set('This exam season was changed somewhere else. Go back and open it again.');
    } else {
      this.error.set(failText(status));
    }
  }
}
