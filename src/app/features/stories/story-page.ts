import { ChangeDetectionStrategy, Component, computed, inject, input, linkedSignal } from '@angular/core';
import { MediaUrlPipe } from '../../core/api/media-url';
import { PassagePage, PassageWord } from '../../core/api/passage.service';
import { SpeechService } from '../../core/speech/speech.service';
import { paragraphs, spokenPage } from './story-text';

/** One page of a story (docs#179): its picture, its text and Read aloud. A tap on a dotted word shows and says its meaning. */
@Component({
  selector: 'app-story-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MediaUrlPipe],
  template: `
    <img [src]="page().picture.url | mediaUrl" [alt]="page().picture.alt" />
    <div class="text">
      @for (p of text(); track $index) {
        <p>@for (s of p; track $index) {@for (piece of s.pieces; track $index) {@if (piece.word; as w) {<button type="button" class="word" [attr.aria-expanded]="meaning() === w" (click)="explain(w)">{{ piece.text }}</button>} @else {{{ piece.text }}}}{{ ' ' }}}</p>
      }
      <div aria-live="polite">
        @if (meaning(); as m) {
          <p class="meaning"><strong>{{ m.word }}</strong>: {{ m.meaning }}</p>
        }
      </div>
      <button type="button" class="tap" [disabled]="!speech.available()" (click)="readAloud()">🔊 Read aloud</button>
      @if (!speech.available()) {
        <p class="quiet">Sound is not working on this device.</p>
      }
    </div>
  `,
  styles: `
    :host { display: grid; gap: 1rem; }
    /* The place of the picture is kept while it loads, so the text does not jump. */
    img { display: block; inline-size: 100%; block-size: clamp(10rem, 30vh, 24rem); object-fit: contain; }
    .text { display: grid; gap: 0.75rem; align-content: start; justify-items: start; min-inline-size: 0; }
    p { margin: 0; font-size: 1.25rem; line-height: 1.6; overflow-wrap: anywhere; }
    .word { display: inline; margin-block-end: -3px; padding: 0 0.1em; border: 0; border-block-end: 3px dotted var(--ss-teal); background: none; color: inherit;
      font: inherit; line-height: inherit; cursor: pointer; touch-action: manipulation; }
    .meaning { padding: 0.5rem 1rem; border-radius: var(--ss-radius); background: var(--ss-teal-soft); }
    .quiet { font-size: 1rem; color: var(--ss-slate); }
    @media (min-width: 768px) {
      :host { grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr); gap: 1.5rem; align-items: start; }
      img { block-size: auto; max-block-size: 65vh; border-radius: var(--ss-radius); }
    }
  `,
})
export class StoryPage {
  readonly page = input.required<PassagePage>();
  readonly words = input<PassageWord[]>([]);
  protected readonly speech = inject(SpeechService);
  protected readonly text = computed(() => paragraphs(this.page(), this.words()));
  /** Closed again on the next page. */
  protected readonly meaning = linkedSignal<PassagePage, PassageWord | null>({ source: this.page, computation: () => null });

  protected explain(w: PassageWord) {
    this.meaning.set(w);
    this.speech.speak(`${w.word}. ${w.meaning}.`);
  }

  protected readAloud() {
    this.speech.speak(spokenPage(this.page()));
  }
}
