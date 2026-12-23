import { ChangeDetectionStrategy, Component, DestroyRef, inject, input, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { switchMap } from 'rxjs';
import { ChapterProgress, ExamService } from '../../core/api/exam.service';
import { MissionService, MissionSummary } from '../../core/api/mission.service';
import { GradeBandService } from '../../core/band/grade-band.service';
import { MissionPath } from '../mission/mission-path';
import { ChapterStars } from './chapter-stars';
import { failText } from './exam-text';

/**
 * One chapter of the child's exam (docs#66): its mission path when it has one (docs#107), stars, the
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
    .book { width: 100%; min-height: var(--ss-tap); margin-top: 1.5rem; }
  `,
})
export class ExamChapter implements OnInit {
  private readonly api = inject(ExamService);
  private readonly missionApi = inject(MissionService);
  private readonly band = inject(GradeBandService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  /** Route param of /chapter/:code. */
  readonly code = input.required<string>();

  protected readonly chapter = signal<ChapterProgress | null>(null);
  protected readonly missions = signal<MissionSummary[]>([]);
  protected readonly error = signal<string | null>(null);

  ngOnInit() {
    this.load();
  }

  protected load() {
    this.error.set(null);
    this.band.load().pipe(switchMap(() => this.api.getMine()), takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (o) => {
        const chapter = o.seasons.filter((s) => s.status === 'ACTIVE').flatMap((s) => s.subjects)
          .flatMap((s) => s.chapters).find((c) => c.code === this.code());
        if (chapter) {
          this.chapter.set(chapter);
          this.loadMissions();
        } else this.router.navigateByUrl('/');
      },
      error: (e) => {
        if ([401, 403, 404].includes(e.status)) this.router.navigateByUrl('/');
        else this.error.set(failText(e.status));
      },
    });
  }

  /** Missions are an extra: when they cannot be read, the page shows the rest. */
  private loadMissions() {
    this.missionApi.getMine().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (o) => this.missions.set(o.chapters.find((c) => c.chapterCode === this.code())?.missions ?? []),
      error: () => {},
    });
  }
}
