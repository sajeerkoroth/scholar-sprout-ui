import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { catchError, forkJoin, map, of, switchMap, timeout } from 'rxjs';
import { BookService, ChildBook } from '../../core/api/book.service';
import { Chapter, ExamSeason, ExamSeasonInput, ExamService, ExamSubjectName } from '../../core/api/exam.service';
import { ChildSummary, FamilyService } from '../../core/api/family.service';
import { SUBJECT_LABEL, SUBJECTS } from '../../core/subjects';
import { Book, bookKey, booksOf, childLabel, dateLabel, examToday, failText } from './exam-text';

/** The saved school book only sets where the page starts, so the page does not wait longer than this for it. */
const BOOK_WAIT_MS = 4000;

type ChapterChoice = Pick<Chapter, 'code' | 'publisher' | 'book' | 'number' | 'title' | 'sourceUrl'>;

/** What the parent fills in for one subject. */
interface Row {
  subject: ExamSubjectName;
  /** Chapters of every textbook of the grade, then those of the active season that are no longer listed. */
  all: ChapterChoice[];
  books: Book[];
  /** Whether the subject is in the exam. The only subject always is. */
  on: boolean;
  /** Key of the textbook the school uses. The season's chapters say which it is, so it is not saved on its own. */
  book: string;
  date: string;
  /** What the date field starts with. Writing `date` back would clear a date that is half typed. */
  loadedDate: string;
  /** Ticks in every book, so going back to a book finds them again; only `picked` counts and is saved. */
  chosen: ReadonlySet<string>;
}

/**
 * A parent sets up a child's exam season, or changes the active one (docs#65): its name, then date, textbook and
 * chapters of each subject (docs#171). A subject whose exam is over stays as it is. Creating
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
  protected readonly rows = signal<Row[]>([]);
  /** Exams of the active season that are over: the API keeps them as they are. */
  protected readonly over = computed(() => (this.season()?.subjects ?? []).filter((s) => s.examDate < this.today));
  /** Each subject has a tick, unless there is only one it could be. */
  protected readonly ticks = computed(() => {
    const rows = this.rows();
    return rows.length > 1 || (this.season()?.subjects ?? []).some((s) => s.subject !== rows[0]?.subject);
  });
  protected readonly name = signal('');
  protected readonly subjectLabel = SUBJECT_LABEL;
  protected readonly dateLabel = dateLabel;
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);

  protected readonly complete = computed(() => {
    const inExam = this.rows().filter((r) => r.on);
    return !!this.name().trim() && inExam.length > 0 && inExam.every((r) => !!r.date && this.picked(r).length > 0);
  });

  ngOnInit() {
    this.load();
  }

  protected load() {
    this.error.set(null);
    this.family.listMyChildren().pipe(
      map((kids) => kids.find((k) => k.id === this.childId) ?? null),
      switchMap((kid) => kid
        ? forkJoin({ kid: of(kid), exams: this.api.getSeasons(kid.id), 
            current: forkJoin(SUBJECTS.map((s) => this.api.listChapters(kid.grade, s))),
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
        const rows = SUBJECTS.map((subject, i) => {
          const now = season?.subjects.find((s) => s.subject === subject);
          // A chapter retired since it was chosen is no longer listed, but may stay in the season with its book.
          const kept = (now?.chapters ?? []).filter((c) => !r.current[i].some((x) => x.code === c.code));
          const all = [...r.current[i], ...kept];
          const books = booksOf(all);
          return {
            subject, all, books, on: !!now, date: now?.examDate ?? '', loadedDate: now?.examDate ?? '',
            book: this.startBook(subject, books, r.exams.seasons, season, r.books.find((b) => b.subject === subject)),
            chosen: new Set(now?.chapters.map((c) => c.code)),
          };
        }).filter((row) => row.all.length && !(row.date && row.date < this.today));
        this.season.set(season);
        this.rows.set(rows);
        if (!this.ticks()) this.rows.set(rows.map((row) => ({ ...row, on: true })));
        this.name.set(season?.name ?? '');
        this.child.set(r.kid);
      },
      error: (e) => this.fail(e.status),
    });
  }

  protected text(event: Event) {
    return (event.target as HTMLInputElement).value;
  }

  protected chaptersOf(r: Row) {
    return r.all.filter((c) => bookKey(c) === r.book);
  }

  protected picked(r: Row) {
    return this.chaptersOf(r).map((c) => c.code).filter((c) => r.chosen.has(c));
  }

  protected allChosen(r: Row) {
    return this.picked(r).length === this.chaptersOf(r).length;
  }

  protected toggle(r: Row, code: string) {
    const chosen = new Set(r.chosen);
    if (!chosen.delete(code)) chosen.add(code);
    this.change(r, { chosen });
  }

  protected toggleAll(r: Row) {
    const chosen = new Set(r.chosen);
    const all = this.allChosen(r);
    this.chaptersOf(r).forEach((c) => all ? chosen.delete(c.code) : chosen.add(c.code));
    this.change(r, { chosen });
  }

  protected change(r: Row, to: Partial<Row>) {
    this.rows.update((rows) => rows.map((x) => (x.subject === r.subject ? { ...x, ...to } : x)));
  }

  protected save(event: Event) {
    event.preventDefault();
    if (!this.complete() || this.saving()) return;
    const season = this.season();
    const input: ExamSeasonInput = {
      name: this.name().trim(),
      subjects: [
        // What the page has no fields for stays as it is.
        ...(season?.subjects ?? []).filter((s) => !this.rows().some((r) => r.subject === s.subject)).map((s) => ({
          subject: s.subject, examDate: s.examDate, chapterCodes: s.chapters.map((c) => c.code),
        })),
        ...this.rows().filter((r) => r.on).map((r) => ({
          subject: r.subject, examDate: r.date, chapterCodes: this.picked(r),
        })),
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
  private startBook(subject: ExamSubjectName, books: Book[], seasons: ExamSeason[], active: ExamSeason | null, school?: ChildBook) {
    const own = !active?.subjects.some((s) => s.subject === subject && s.chapters.length) && school
      && books.find((b) => b.key === bookKey(school));
    if (own) return own.key;
    const before = [...(active ? [active] : []), ...seasons]
      .flatMap((s) => s.subjects).filter((s) => s.subject === subject).flatMap((s) => s.chapters)[0];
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
