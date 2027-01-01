import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { switchMap } from 'rxjs';
import { MediaUrlPipe } from '../../core/api/media-url';
import { PassageOverview, PassageService, PassageSummary } from '../../core/api/passage.service';
import { GradeBandService } from '../../core/band/grade-band.service';
import { SpeechService } from '../../core/speech/speech.service';
import { failText } from '../exam/exam-text';

/** The child's reading stories (docs#179), /stories, as covers. Which ones, their order and the next one are the API's. */
@Component({
  selector: 'app-stories',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, MediaUrlPipe],
  template: `
    <main class="card">
      <a class="back" routerLink="/">‹ Home</a>
      @if (overview(); as o) {
        <h1>Stories</h1>
        <ul>
          @for (s of o.passages; track s.code) {
            <li>
              <a class="story" [class.next]="s.code === o.next" [routerLink]="['/story', s.code, partToRead(s)]">
                <img [src]="s.cover.url | mediaUrl" [alt]="s.cover.alt" />
                <span class="text">
                  @if (s.code === o.next) { <span class="flag">{{ s.partsDone ? 'Keep reading' : 'Read next' }}</span> }
                  <strong>{{ s.title }}</strong>
                  <span class="muted">{{ state(s) }}</span>
                </span>
              </a>
              @if (band.isJunior()) {
                <button type="button" class="tap" [disabled]="!speech.available()" (click)="speech.speak(s.title + '. ' + state(s))"
                        [attr.aria-label]="'Read ' + s.title + ' aloud'">🔊 Read aloud</button>
              }
            </li>
          } @empty {
            <li>No stories yet. Come back soon!</li>
          }
        </ul>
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
    h1 { margin-block-end: 1rem; }
    ul { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(18rem, 100%), 1fr)); gap: 1rem; margin: 0 0 1rem; padding: 0; list-style: none; }
    li { display: grid; gap: 0.5rem; align-content: start; }
    .story { display: grid; overflow: hidden; border: 2px solid var(--ss-line-strong); border-radius: var(--ss-radius-lg); background: #fff;
      color: var(--ss-ink); text-decoration: none; }
    .story.next { border: 4px solid var(--ss-blue); }
    img { display: block; inline-size: 100%; aspect-ratio: 2 / 1; object-fit: cover; }
    .text { display: grid; gap: 0.25rem; justify-items: start; padding: 0.75rem 1rem; }
    strong { font-size: 1.3rem; line-height: 1.3; }
    .flag { padding: 0.1rem 0.75rem; border-radius: var(--ss-radius-full); background: var(--ss-blue); color: #fff; font-weight: 700; }
  `,
})
export class Stories {
  private readonly api = inject(PassageService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly band = inject(GradeBandService);
  protected readonly speech = inject(SpeechService);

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

  /** The part after those done; a finished story starts again. Parts can be done out of order, but are listed from the first. */
  protected partToRead(s: PassageSummary) {
    return s.partsDone < s.parts ? s.partsDone + 1 : 1;
  }

  protected state(s: PassageSummary) {
    if (s.partsDone === s.parts) return 'Done. Read it again!';
    return s.parts === 1 ? 'A short story' : s.partsDone ? `${s.partsDone} of ${s.parts} parts done` : `${s.parts} parts`;
  }
}
