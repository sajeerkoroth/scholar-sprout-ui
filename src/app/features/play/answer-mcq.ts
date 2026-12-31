import { ChangeDetectionStrategy, Component, computed, input, model, output } from '@angular/core';
import { MediaUrlPipe } from '../../core/api/media-url';
import { ServedItem } from '../../core/api/practice.service';

/** What to say for an answer: its words, or what its picture shows when it has none (docs#184). */
export const optionWords = (o: NonNullable<ServedItem['options']>[number]) => o.text || (o.media?.alt ?? '');

/** MCQ: one big button per option, with its picture if it has one. The value is the option id the server grades. */
@Component({
  selector: 'app-answer-mcq',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MediaUrlPipe],
  template: `
    <div class="choices" [class.long]="long()" [class.pictured]="pictured()" role="radiogroup" aria-label="Choices">
      @for (o of options(); track o.id) {
        <button type="button" role="radio" class="tap choice" [class.on]="value() === o.id"
                [attr.aria-checked]="value() === o.id" [disabled]="disabled()" (click)="choose(o)">
          @if (o.media; as m) {
            <img [src]="m.url | mediaUrl" [alt]="m.alt" />
          }
          {{ o.text }}
          @if (value() === o.id) {
            <svg class="tick" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 12.5l4 4 8-9" /></svg>
          }
        </button>
      }
    </div>
  `,
  styles: `
    .choices { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(max(7rem, 40%), 100%), 1fr)); gap: 0.75rem; }
    /* The rem part gives one column when large system text would split a number. */
    .long { grid-template-columns: repeat(auto-fit, minmax(min(max(14rem, 40%), 100%), 1fr)); }
    /* Two by two on a phone. The picture's place is kept while it loads, so the buttons do not move. */
    .pictured { grid-template-columns: repeat(auto-fit, minmax(min(max(8rem, 40%), 100%), 1fr)); }
    .pictured .choice { display: flex; flex-direction: column; align-items: center; justify-content: flex-end; gap: 0.35rem; padding: 0.6rem;
      min-inline-size: 0; font-size: 1.15rem; }
    img { display: block; inline-size: 100%; block-size: clamp(6rem, 18vh, 11rem); object-fit: contain; }
    .choice { position: relative; font-size: 1.35rem; overflow-wrap: anywhere; }
    /* 4px: the border and a ring, so choosing never moves the text. */
    .choice.on { background: var(--ss-blue-soft); color: var(--ss-ink); box-shadow: 0 0 0 2px var(--ss-blue); }
    .tick { position: absolute; inset-block-start: -0.6rem; inset-inline-start: -0.4rem; inline-size: 1.4rem; block-size: 1.4rem;
      border-radius: 50%; background: var(--ss-blue); }
    .tick path { fill: none; stroke: #fff; stroke-width: 3; stroke-linecap: round; stroke-linejoin: round; }
  `,
})
export class AnswerMcq {
  readonly options = input.required<NonNullable<ServedItem['options']>>();
  readonly disabled = input(false);
  readonly value = model('');
  /** A tap on an answer, so that it can be read aloud. */
  readonly picked = output<string>();
  /** Short answers stand two by two; longer ones get a full row where two would not fit. */
  protected readonly long = computed(() => this.options().some((o) => o.text.length > 6));
  protected readonly pictured = computed(() => this.options().some((o) => o.media));

  protected choose(o: NonNullable<ServedItem['options']>[number]) {
    this.value.set(o.id);
    this.picked.emit(optionWords(o));
  }
}
