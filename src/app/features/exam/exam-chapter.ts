import { ChangeDetectionStrategy, Component, DestroyRef, inject, input, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { catchError, forkJoin, of, switchMap, timeout } from 'rxjs';
import { BookService } from '../../core/api/book.service';
import { ChapterProgress, ExamService } from '../../core/api/exam.service';
import { MissionService, MissionSummary } from '../../core/api/mission.service';
import { GradeBandService } from '../../core/band/grade-band.service';
import { MissionPath } from '../mission/mission-path';
import { ChapterStars } from './chapter-stars';
import { failText } from './exam-text';

/** An exam chapter does not wait longer than this for the child's book. */
const BOOK_WAIT_MS = 4000;

/**
 * One chapter of the child's exam (docs#66) or school book (docs#121). In the book it has Practise, Advanced (docs#131) and "We're on this
 * chapter", with or without an exam. The rest is the same for both: its mission path when it has one (docs#107), stars, the
 * "Chapter ready" badge, what they learn and the official NCERT PDF. The PDF is the one external link a child sees (DECISIONS, Exam Prep: link the official chapter PDFs).
 */
@Component({
  selector: 'app-exam-chapter',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, ChapterStars, MissionPath],
  template: `
    <main class="card">
      <a class="back" routerLink="/">‹ Home</a>
      @if (chapter(); as c) {
        <p class="muted small">{{ c.book }}, chapter {{ c.number }}</p>
        <h1>{{ c.title }}</h1>
        @if (missions().length) {
          <app-mission-path [missions]="missions()" />
        }
        @if (c.readyAt) {
          <p><span class="tag ready">🏅 Chapter ready</span></p>
        }
        @if (c.progress !== undefined) {
          <p><app-chapter-stars [progress]="c.progress" /></p>
        } @else {
          <p>Use your book for this chapter.</p>
        }
        @if (inBook()) {
          @if (c.skillsInApp > 0) {
            <a class="button book" [routerLink]="['/play/chapter', c.code]">Practise</a>
            @if (c.advanced) {
              <a class="button secondary book" [routerLink]="['/play/chapter', c.code, 'advanced']">Advanced</a>
            }
          }
          @if (current()) {
            <p class="here" role="status">📍 Our class is here</p>
          } @else {
            <button type="button" class="secondary book" [disabled]="saving()" (click)="setCurrent()">📍 We're on this chapter</button>
          }
          @if (saveError(); as text) {
            <p class="error" role="alert">{{ text }}</p>
          }
        }
        @if (c.outcomes.length) {
          <h2>What you learn</h2>
          <ul>
            @for (o of c.outcomes; track o.id) {
              <li>{{ o.text }}</li>
            }
          </ul>
        }
        @if (c.sourceUrl) {
          <a class="button book" [href]="c.sourceUrl" target="_blank" rel="noopener noreferrer"
             [attr.aria-label]="'Open the NCERT book chapter, ' + c.title + ' (PDF, opens in a new tab)'">📖 Open the book chapter ↗</a>
        }
      } @else if (error()) {
        <p class="error" role="alert">{{ error() }}</p>
        <button type="button" class="book" (click)="load()">Try again</button>
      } @else {
        <p class="muted" role="status">Loading…</p>
      }
    </main>
  `,
  styleUrl: './exam.scss',
  styles: `
    .back { min-height: var(--ss-tap); }
    .book { width: 100%; min-height: var(--ss-tap); margin-top: 1rem; }
    .here { margin-top: 1rem; font-weight: 700; color: var(--ss-blue); }
  `,
})
export class ExamChapter implements OnInit {
  private readonly api = inject(ExamService);
  private readonly bookApi = inject(BookService);
  private readonly missionApi = inject(MissionService);
  private readonly band = inject(GradeBandService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  /** Route param of /chapter/:code. */
  readonly code = input.required<string>();

  protected readonly chapter = signal<ChapterProgress | null>(null);
  protected readonly missions = signal<MissionSummary[]>([]);
  /** Whether this is a chapter of the child's school book, and the one the class is on. */
  protected readonly inBook = signal(false);
  protected readonly current = signal(false);
  protected readonly saving = signal(false);
  protected readonly saveError = signal<string | null>(null);
  protected readonly error = signal<string | null>(null);

  ngOnInit() {
    this.load();
  }

  protected load() {
    this.error.set(null);
    this.band.load().pipe(switchMap(() => forkJoin({
      o: this.api.getMine(),
      // An exam chapter still opens when the book cannot be read, or not in time.
      book: this.bookApi.mine().pipe(timeout(BOOK_WAIT_MS), catchError((e: { status?: number }) => of({ failed: e.status ?? 0 }))),
    })), takeUntilDestroyed(this.destroyRef)).subscribe({
      next: ({ o, book }) => {
        const mine = book && 'chapters' in book ? book.chapters.find((c) => c.code === this.code()) : undefined;
        const chapter = o.seasons.filter((s) => s.status === 'ACTIVE').flatMap((s) => s.subjects)
          .flatMap((s) => s.chapters).find((c) => c.code === this.code()) ?? mine;
        if (chapter) {
          this.inBook.set(!!mine);
          this.current.set(!!book && 'chapters' in book && book.currentChapter?.code === this.code());
          this.chapter.set(chapter);
          this.loadMissions();
        } else if (book && 'failed' in book) this.fail(book.failed);
        else this.router.navigateByUrl('/');
      },
      error: (e) => this.fail(e.status),
    });
  }

  protected setCurrent() {
    this.saving.set(true);
    this.saveError.set(null);
    this.bookApi.setMyChapter(this.code()).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.saving.set(false);
        this.current.set(true);
      },
      error: (e) => {
        this.saving.set(false);
        this.saveError.set(failText(e.status));
      },
    });
  }

  private fail(status: number) {
    if ([401, 403, 404].includes(status)) this.router.navigateByUrl('/');
    else this.error.set(failText(status));
  }

  /** Missions are an extra: when they cannot be read, the page shows the rest. */
  private loadMissions() {
    this.missionApi.getMine().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (o) => this.missions.set(o.chapters.find((c) => c.chapterCode === this.code())?.missions ?? []),
      error: () => {},
    });
  }
}
