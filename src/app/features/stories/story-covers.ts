import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MediaUrlPipe } from '../../core/api/media-url';
import { PassageOverview, PassageSummary } from '../../core/api/passage.service';
import { GradeBandService } from '../../core/band/grade-band.service';
import { SpeechService } from '../../core/speech/speech.service';

/** The part after those done; a finished story starts again. Parts can be done out of order, but are listed from the first. */
export const partToRead = (s: PassageSummary) => (s.partsDone < s.parts ? s.partsDone + 1 : 1);

/** The reading stories as covers (docs#179), on /stories and on the English page (docs#209). */
@Component({
  selector: 'app-story-covers',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, MediaUrlPipe],
  template: `
    <ul>
      @for (s of stories().passages; track s.code) {
        <li>
          <a class="story" [class.next]="s.code === stories().next" [routerLink]="['/story', s.code, partToRead(s)]">
            <img [src]="s.cover.url | mediaUrl" [alt]="s.cover.alt" />
            <span class="text">
              @if (s.code === stories().next) { <span class="flag">{{ s.partsDone ? 'Keep reading' : 'Read next' }}</span> }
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
  `,
  styles: `
    :host { display: block; }
    ul { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(18rem, 100%), 1fr)); gap: 1rem; margin: 0; padding: 0; list-style: none; }
    li { display: grid; gap: 0.5rem; align-content: start; }
    .story { display: grid; overflow: hidden; border: 2px solid var(--ss-line-strong); border-radius: var(--ss-radius-lg); background: #fff;
      color: var(--ss-ink); text-decoration: none; }
    .story.next { border: 4px solid var(--ss-blue); }
    img { display: block; inline-size: 100%; aspect-ratio: 2 / 1; object-fit: cover; }
    .text { display: grid; gap: 0.25rem; justify-items: start; padding: 0.75rem 1rem; }
    strong { font-size: 1.3rem; line-height: 1.3; }
    .muted { color: var(--ss-slate); }
    .flag { padding: 0.1rem 0.75rem; border-radius: var(--ss-radius-full); background: var(--ss-blue); color: #fff; font-weight: 700; }
  `,
})
export class StoryCovers {
  readonly stories = input.required<PassageOverview>();
  protected readonly band = inject(GradeBandService);
  protected readonly speech = inject(SpeechService);
  protected readonly partToRead = partToRead;

  protected state(s: PassageSummary) {
    if (s.partsDone === s.parts) return 'Done. Read it again!';
    return s.parts === 1 ? 'A short story' : s.partsDone ? `${s.partsDone} of ${s.parts} parts done` : `${s.parts} parts`;
  }
}
