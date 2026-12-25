import { ChangeDetectionStrategy, Component, computed, input, model } from '@angular/core';
import { ServedItem } from '../../core/api/practice.service';

/** MCQ: one big button per option. The value is the option id the server grades. */
@Component({
  selector: 'app-answer-mcq',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="choices" [class.long]="long()" role="radiogroup" aria-label="Choices">
      @for (o of options(); track o.id) {
        <button type="button" role="radio" class="tap choice" [class.on]="value() === o.id"
                [attr.aria-checked]="value() === o.id" [disabled]="disabled()" (click)="value.set(o.id)">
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
  /** Short answers stand two by two; longer ones get a full row where two would not fit. */
  protected readonly long = computed(() => this.options().some((o) => o.text.length > 6));
}
