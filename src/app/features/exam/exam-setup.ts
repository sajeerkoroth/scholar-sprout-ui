import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { forkJoin, map, of, switchMap } from 'rxjs';
import { Chapter, ExamSeason, ExamSeasonInput, ExamService, ExamSubjectName } from '../../core/api/exam.service';
import { ChildSummary, FamilyService } from '../../core/api/family.service';
import { childLabel, examToday, failText } from './exam-text';

/** Phase 1 has Maths chapters only; other subjects of a season are kept as they are. */
const SUBJECT: ExamSubjectName = 'MATHS';

type ChapterChoice = Pick<Chapter, 'code' | 'book' | 'number' | 'title' | 'sourceUrl'>;

/**
 * A parent sets up a child's exam season, or changes the active one (docs#65): name, date and chapters. Creating
 * one turns exam mode on. The API checks the rules (dates, chapters, one active season).
 */
@Component({
  selector: 'app-exam-setup',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink],
  templateUrl: './exam-setup.html',
  styleUrl: './exam.scss',
})
export class ExamSetup implements OnInit {
  private readonly api = inject(ExamService);
  private readonly family = inject(FamilyService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly childId = inject(ActivatedRoute).snapshot.paramMap.get('childId')!;
  protected readonly childLabel = childLabel;
  protected readonly today = examToday();

  protected readonly child = signal<ChildSummary | null>(null);
  /** The active season being changed; null when a new one is set up. */
  protected readonly season = signal<ExamSeason | null>(null);
  protected readonly chapters = signal<ChapterChoice[]>([]);
  protected readonly name = signal('');
  protected readonly date = signal('');
  /** What the date field starts with. Writing `date` back would clear a date that is half typed. */
  protected readonly loadedDate = signal('');
  protected readonly chosen = signal<ReadonlySet<string>>(new Set());
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);

  protected readonly allChosen = computed(() => this.chosen().size === this.chapters().length);
  protected readonly complete = computed(() => !!this.name().trim() && !!this.date() && this.chosen().size > 0);

  ngOnInit() {
    this.load();
  }

  protected load() {
    this.error.set(null);
    this.family.listMyChildren().pipe(
      map((kids) => kids.find((k) => k.id === this.childId) ?? null),
      switchMap((kid) => kid
        ? forkJoin({ kid: of(kid), exams: this.api.getSeasons(kid.id), current: this.api.listChapters(kid.grade, SUBJECT) })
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
        // A chapter retired since it was chosen is no longer listed, but may stay in the season.
        const kept = (subject?.chapters ?? []).filter((c) => !r.current.some((x) => x.code === c.code));
        this.season.set(season);
        this.chapters.set([...r.current, ...kept]);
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
    this.chosen.set(new Set(this.allChosen() ? [] : this.chapters().map((c) => c.code)));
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
          chapterCodes: this.chapters().map((c) => c.code).filter((c) => this.chosen().has(c)),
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
