import { ChangeDetectionStrategy, Component, computed, input, model, output } from '@angular/core';

const MAX_LETTERS = 20;

/**
 * DICTATION: the child hears the word (never sees it), then spells it with the letter pad, or (Explorer) by
 * typing. Junior has no typing field: the spelling so far shows in a read-only line above the pad.
 * The word itself is not an input here: the player owns the read-aloud.
 * FILL_BLANK (docs#174) uses the same pad for the word missing from a sentence: there is no word to hear.
 */
@Component({
  selector: 'app-answer-dictation',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (heard()) {
      <button type="button" class="tap listen" [disabled]="disabled() || !canSpeak()" (click)="listen.emit()">
        🔊 Hear the word
      </button>
    }
    @if (typing()) {
      <label class="field">
        <span class="sr">{{ label() }}</span>
        <input type="text" class="typed" [value]="value()" [disabled]="disabled()" [attr.maxlength]="max"
               autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" inputmode="text"
               (input)="typed($event)" />
      </label>
    } @else {
      <output class="typed shown" aria-live="polite" [attr.aria-label]="label()">{{ value() || '?' }}</output>
    }
    <div class="pad" role="group" aria-label="Letter pad">
      @for (k of letters; track k) {
        <button type="button" class="tap key" [disabled]="disabled()" (click)="press(k)">{{ k }}</button>
      }
      <button type="button" class="tap key ghost" [disabled]="disabled() || !value()" aria-label="Delete"
              (click)="back()">⌫</button>
    </div>
  `,
  styles: `
    .listen { inline-size: 100%; margin-block-end: 0.75rem; font-size: 1.2rem; }
    .field { display: block; margin-block-end: 0.75rem; }
    .typed { box-sizing: border-box; inline-size: 100%; min-block-size: var(--ss-tap); font-size: 1.8rem;
      text-align: center; letter-spacing: 0.1em; border: 2px solid var(--ss-line-strong); border-radius: var(--ss-radius);
      background: #fff; color: var(--ss-ink); }
    .shown { display: flex; align-items: center; justify-content: center; margin-block-end: 0.75rem;
      font-weight: 700; overflow-wrap: anywhere; }
    .pad { display: grid; grid-template-columns: repeat(auto-fill, minmax(var(--ss-tap), 1fr)); gap: 0.4rem; }
    .key { font-size: 1.4rem; padding: 0; }
    .sr { position: absolute; inline-size: 1px; block-size: 1px; overflow: hidden; clip-path: inset(50%); }
  `,
})
export class AnswerDictation {
  readonly canSpeak = input(true);
  /** Dictation: the word is heard. False when it is missing from a sentence the child reads. */
  readonly heard = input(true);
  /** Explorer may type; Junior spells with the letter pad only (no free typing). */
  readonly typing = input(true);
  readonly disabled = input(false);
  readonly value = model('');
  readonly listen = output<void>();

  protected readonly label = computed(() => (this.heard() ? 'Your spelling' : 'Your word'));
  protected readonly max = MAX_LETTERS;
  protected readonly letters = 'abcdefghijklmnopqrstuvwxyz'.split('');

  protected press(k: string) {
    if (this.value().length < MAX_LETTERS) this.value.set(this.value() + k);
  }

  protected back() {
    this.value.set(this.value().slice(0, -1));
  }

  protected typed(e: Event) {
    this.value.set((e.target as HTMLInputElement).value.slice(0, MAX_LETTERS));
  }
}
