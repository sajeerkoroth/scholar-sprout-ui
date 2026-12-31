import { ChangeDetectionStrategy, Component, computed, DestroyRef, effect, inject, input, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { catchError, forkJoin, of, switchMap } from 'rxjs';
import { BookService, MyBooks } from '../../core/api/book.service';
import { ExamService, ExamSubject } from '../../core/api/exam.service';
import { MissionOverview, MissionService } from '../../core/api/mission.service';
import { GradeBandService } from '../../core/band/grade-band.service';
import { MenuService } from '../../core/menu/menu.service';
import { SUBJECT_LABEL, subjectPath } from '../../core/subjects';
import { WideScreen } from '../../core/layout/wide-screen';
import { BookChapters } from '../book/book-chapters';
import { BookTitle } from '../book/book-title';
import { ClassHere } from '../book/class-here';
import { MissionPath } from '../mission/mission-path';
import { FindLink } from '../topic/find-link';
import { ChapterStars } from './chapter-stars';
import { failText } from './exam-text';

/**
 * One chapter of the child's exam (docs#66) or school book (docs#121). In the book it has Practise, Advanced (docs#131) and "We're on this
 * chapter", with or without an exam. The rest is the same for both: its mission path when it has one (docs#107), stars, the
 * "Chapter ready" badge, what they learn and the official NCERT PDF. The PDF is the one external link a child sees (DECISIONS, Exam Prep: link the official chapter PDFs).
 * On a wide screen a chapter of the book has the book's chapters beside it (docs#148); choosing one reads nothing again.
 */
@Component({
  selector: 'app-exam-chapter',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, ChapterStars, MissionPath, BookChapters, BookTitle, ClassHere, FindLink],
  template: `
    <main class="card" [class.wide]="list()">
      @if (list(); as b) {
        <app-book-title [book]="b" />
        <app-find-link [subject]="b.subject" />
      } @else if (book(); as b) {
        <a class="back" [routerLink]="['/my-book', subjectPath(b.subject)]">‹ {{ subjectLabel[b.subject] }}</a>
      } @else {
        <a class="back" routerLink="/">‹ Home</a>
      }
      @if (chapter(); as c) {
        <div [class.split]="list()">
          @if (list(); as b) {
            <app-book-chapters [chapters]="b.chapters" [current]="classAt()" [open]="c.code" />
          }
          <div class="parts" [class.soft]="list()">
            <header>
              <p class="muted">{{ c.book }}, chapter {{ c.number }}</p>
              <h1>{{ c.title }}</h1>
              <div class="row">
                @if (c.progress !== undefined) {
                  <app-chapter-stars [progress]="c.progress" />
                } @else {
                  <p>Use your book for this chapter.</p>
                }
                @if (c.readyAt) {
                  <span class="ready">🏅 Chapter ready</span>
                }
              </div>
            </header>
            @if (missions().length) {
              <app-mission-path [missions]="missions()" />
            }
            @if (inBook() && c.skillsInApp > 0) {
              <div class="row">
                <a class="button go" [routerLink]="['/play/chapter', c.code]">Practise</a>
                @if (c.advanced) {
                  <a class="button secondary go" [routerLink]="['/play/chapter', c.code, 'advanced']">Advanced</a>
                }
              </div>
            }
            @if (c.outcomes.length) {
              <section class="soft">
                <h2>What you learn</h2>
                <ul>
                  @for (o of c.outcomes; track o.id) {
                    <li>{{ o.text }}</li>
                  }
                </ul>
              </section>
            }
            @if (c.sourceUrl) {
              <a class="button secondary book" [href]="c.sourceUrl" target="_blank" rel="noopener noreferrer"
                 [attr.aria-label]="'Open the NCERT book chapter, ' + c.title + ' (PDF, opens in a new tab)'">📖 Open the book chapter ↗</a>
            }
            @if (inBook()) {
              @if (classAt() === c.code) {
                <p role="status"><app-class-here /></p>
              } @else {
                <button type="button" class="secondary book" [disabled]="saving()" (click)="setCurrent()">📍 We're on this chapter</button>
              }
              @if (saveError(); as text) {
                <p class="error" role="alert">{{ text }}</p>
              }
            }
          </div>
        </div>
      } @else if (error()) {
        <p class="error" role="alert">{{ error() }}</p>
        <button type="button" class="book" (click)="load()">Try again</button>
      } @else {
        <p class="muted" role="status">Loading…</p>
      }
    </main>
  `,
  styleUrl: '../book/book.scss',
  styles: `
    app-find-link { margin-block-start: 0.75rem; max-inline-size: 28rem; }
    .parts { display: grid; grid-template-columns: minmax(0, 1fr); gap: 1.25rem; }
    .row { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem; }
    .go { flex: 1 1 7rem; min-height: var(--ss-tap); }
    .book { width: 100%; min-height: var(--ss-tap); }
    .ready { font-size: 0.85rem; font-weight: 700; padding: 0.2rem 0.6rem; border-radius: 1rem; background: var(--ss-green-soft);
      color: var(--ss-green); }
    ul { margin: 0.5rem 0 0; padding-inline-start: 1.25rem; }
  `,
})
export class ExamChapter {
  private readonly api = inject(ExamService);
  private readonly bookApi = inject(BookService);
  private readonly missionApi = inject(MissionService);
  private readonly band = inject(GradeBandService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly wide = inject(WideScreen);

  /** Route param of /chapter/:code. */
  readonly code = input.required<string>();

  /** What was read: the coming exams, and the child's books, or why one could not be read. */
  private readonly data = signal<({ exams: ExamSubject[] } & MyBooks) | null>(null);
  private readonly missionData = signal<MissionOverview | null>(null);
  private loading = false;

  private readonly exam = computed(() => this.data()?.exams.find((s) => s.chapters.some((c) => c.code === this.code())));
  /** The child's book this chapter is in, if any. */
  protected readonly book = computed(() => this.data()?.books.find((b) => b.chapters.some((c) => c.code === this.code())));
  protected readonly chapter = computed(() =>
    (this.exam() ?? this.book())?.chapters.find((c) => c.code === this.code()));
  protected readonly inBook = computed(() => !!this.book());
  /** The book whose chapters stand beside this one, on a wide screen. */
  protected readonly list = computed(() => (this.wide.on() ? this.book() : null));
  protected readonly missions = computed(() =>
    this.missionData()?.chapters.find((c) => c.chapterCode === this.code())?.missions ?? []);
  /** Code of the chapter the class is on, in this chapter's book. */
  protected readonly classAt = computed(() => this.book()?.currentChapter?.code);
  protected readonly subjectLabel = SUBJECT_LABEL;
  protected readonly subjectPath = subjectPath;
  protected readonly saving = signal(false);
  protected readonly saveError = signal<string | null>(null);
  protected readonly error = signal<string | null>(null);

  constructor() {
    effect(() => {
      this.code(); // the router keeps this component when only the code changes
      untracked(() => this.open());
    });
    const menu = inject(MenuService);
    effect(() => {
      const subject = (this.book() ?? this.exam())?.subject;
      if (subject) menu.subject.set(subject);
    });
  }

  protected load() {
    if (this.loading) return; // it ends with the chapter of that moment
    this.loading = true;
    this.error.set(null);
    this.band.load().pipe(switchMap(() => forkJoin({
      o: this.api.getMine(),
      // An exam chapter still opens when the book cannot be read, or not in time.
      mine: this.bookApi.allMine().pipe(
        catchError((e: { status?: number }) => of<MyBooks>({ books: [], failed: e.status ?? 0 }))),
    })), takeUntilDestroyed(this.destroyRef)).subscribe({
      next: ({ o, mine }) => {
        this.loading = false;
        this.data.set({ exams: o.seasons.filter((s) => s.status === 'ACTIVE').flatMap((s) => s.subjects), ...mine });
        this.settle();
      },
      error: (e) => {
        this.loading = false;
        this.fail(e.status);
      },
    });
  }

  protected setCurrent() {
    const code = this.code();
    const book = this.book();
    const currentChapter = book?.chapters.find((c) => c.code === code);
    if (!book || !currentChapter) return;
    this.saving.set(true);
    this.saveError.set(null);
    this.bookApi.setMyChapter(book.subject, code).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.saving.set(false);
        this.data.update((d) => d && { ...d, books: d.books.map((b) => (b.subject === book.subject ? { ...b, currentChapter } : b)) });
      },
      error: (e) => {
        this.saving.set(false);
        if (code === this.code()) this.saveError.set(failText(e.status));
      },
    });
  }

  private open() {
    this.saveError.set(null);
    const data = this.data();
    if (data && (data.failed === undefined || this.chapter())) {
      this.error.set(null);
      window.scrollTo?.({ top: 0 }); // from a chapter further down the list
      this.settle();
    } else this.load();
  }

  /** The data is there: this chapter's missions, or why there is no chapter. */
  private settle() {
    const failed = this.data()?.failed;
    if (this.chapter()) {
      if (!this.missionData()) this.loadMissions();
    } else if (failed !== undefined) this.fail(failed);
    else this.router.navigateByUrl('/');
  }

  private fail(status: number) {
    if ([401, 403, 404].includes(status)) this.router.navigateByUrl('/');
    else this.error.set(failText(status));
  }

  /** Missions are an extra: when they cannot be read, the page shows the rest. */
  private loadMissions() {
    this.missionApi.getMine().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (o) => this.missionData.set(o),
      error: () => {},
    });
  }
}
