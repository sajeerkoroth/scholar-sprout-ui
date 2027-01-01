import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { switchMap } from 'rxjs';
import { PassageOverview, PassageService } from '../../core/api/passage.service';
import { GradeBandService } from '../../core/band/grade-band.service';
import { SpeechService } from '../../core/speech/speech.service';
import { failText } from '../exam/exam-text';
import { StoryCovers } from './story-covers';

/** The child's reading stories (docs#179), /stories, as covers. Which ones, their order and the next one are the API's. */
@Component({
  selector: 'app-stories',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, StoryCovers],
  template: `
    <main class="card">
      <a class="back" routerLink="/english">‹ English</a>
      @if (overview(); as o) {
        <h1>Stories</h1>
        <app-story-covers [stories]="o" />
        <a class="back" routerLink="/credits">Who made the pictures?</a>
      } @else if (error()) {
        <p class="error" role="alert">{{ error() }}</p>
        <button type="button" (click)="load()">Try again</button>
      } @else {
        <p class="muted" role="status">Loading…</p>
      }
    </main>
  `,
  styleUrl: '../book/book.scss',
  styles: `
    main { inline-size: min(56rem, 100%); }
    h1, app-story-covers { margin-block-end: 1rem; }
  `,
})
export class Stories {
  private readonly api = inject(PassageService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly band = inject(GradeBandService);
  private readonly speech = inject(SpeechService);

  protected readonly overview = signal<PassageOverview | null>(null);
  protected readonly error = signal<string | null>(null);

  constructor() {
    this.destroyRef.onDestroy(() => this.speech.stop());
    this.load();
  }

  protected load() {
    this.error.set(null);
    this.band.load().pipe(switchMap(() => this.api.getMine()), takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (o) => this.overview.set(o),
      error: (e) => {
        if ([401, 403].includes(e.status)) this.router.navigateByUrl('/');
        else this.error.set(failText(e.status));
      },
    });
  }
}
