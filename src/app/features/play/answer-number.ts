import { ChangeDetectionStrategy, Component, input, model } from '@angular/core';

const MAX_DIGITS = 6;

/** NUMBER: an on-screen keypad, so no phone keyboard covers the question. */
@Component({
  selector: 'app-answer-number',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <output class="shown" aria-live="polite" aria-label="Your answer">
      {{ value() || '?' }}@if (unit()) {<span class="unit"> {{ unit() }}</span>}
    </output>
    <div class="pad" role="group" aria-label="Number keypad">
      @for (k of keys; track k) {
        <button type="button" class="tap key" [disabled]="disabled()" (click)="press(k)">{{ k }}</button>
      }
      <button type="button" class="tap key ghost" [disabled]="disabled() || !value()" aria-label="Delete"
              (click)="back()">⌫</button>
    </div>
  `,
  styles: `
    .shown { display: block; box-sizing: border-box; max-inline-size: 26rem; margin: 0 auto 0.75rem; padding: 0.25rem 1rem;
      border: 2px solid var(--ss-line); border-radius: var(--ss-radius-md); background: #fff; text-align: center;
      font-size: 2rem; font-weight: 700; letter-spacing: 0.08em; }
    .unit { font-size: 1.25rem; font-weight: 400; color: var(--ss-slate); letter-spacing: 0; }
    .pad { display: grid; grid-template-columns: repeat(3, 1fr); gap: 0.6rem; max-inline-size: 26rem; margin-inline: auto; }
    .key { font-size: 1.6rem; }
    .key:nth-child(10) { grid-column: 2; }
  `,
})
export class AnswerNumber {
  readonly unit = input<string | null | undefined>(null);
  readonly disabled = input(false);
  readonly value = model('');

  protected readonly keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'];

  protected press(k: string) {
    if (this.value().length < MAX_DIGITS) this.value.set(this.value() + k);
  }

  protected back() {
    this.value.set(this.value().slice(0, -1));
  }
}
