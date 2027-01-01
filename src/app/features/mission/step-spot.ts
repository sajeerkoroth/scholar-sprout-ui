import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { components } from '../../core/api/schema';
import { unmarked } from './mission-text';

interface Word { id: string; before: string; text: string; after: string; fits: boolean; hint: string }

/** Tap the words that fit, in sentences. A wrong word gets its sentence's hint (docs#210). */
@Component({
  selector: 'app-step-spot',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @for (words of sentences(); track $index) {
      <p class="sentence">
        @for (w of words; track w.id) {
          <span class="part">{{ w.before }}@if (w.text) {<button type="button" class="tap" [class.found]="found().has(w.id)"
            [attr.aria-pressed]="found().has(w.id)" (click)="tap(w)">{{ w.text }}</button>}{{ w.after + ' ' }}</span>
        }
      </p>
    }
    <p class="count">Found {{ found().size }} of {{ all() }}</p>
  `,
  styleUrl: './activity.scss',
  styles: `
    .sentence { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem 0.35rem; margin: 0; font-size: 1.25rem; font-weight: 700; }
    .sentence + .sentence { padding-block-start: 1rem; border-block-start: 2px solid var(--ss-line); }
    .part { display: inline-flex; align-items: center; max-inline-size: 100%; }
    .tap { min-inline-size: max(44px, calc(var(--ss-tap) * 0.75)); padding-inline: 0.5rem; border-color: var(--ss-line); overflow-wrap: anywhere; }
    .found { border-color: var(--ss-green); background: var(--ss-green-soft); text-decoration: underline; text-decoration-thickness: 3px; text-underline-offset: 0.25em; }
  `,
})
export class StepSpot {
  readonly step = input.required<components['schemas']['MissionSpotStep']>();
  readonly reply = output<string>();
  readonly solved = output<void>();

  /** Signs around a word stand outside its button. */
  protected readonly sentences = computed(() => this.step().sentences.map(({ text, hint }, s) => text.trim().split(/\s+/).map((part, i): Word => {
    const [, before, word, after] = /^([^\p{L}\p{N}]*)(.*?)([^\p{L}\p{N}]*)$/u.exec(unmarked(part))!;
    return { id: `${s}-${i}`, before, text: word, after, fits: part.includes('['), hint };
  })));
  protected readonly all = computed(() => this.sentences().flat().filter((w) => w.fits).length);
  protected readonly found = signal<ReadonlySet<string>>(new Set());

  protected tap(w: Word) {
    if (this.found().has(w.id) || this.found().size === this.all()) return;
    if (!w.fits) {
      this.reply.emit(w.hint);
      return;
    }
    this.found.update((f) => new Set(f).add(w.id));
    const left = this.all() - this.found().size;
    this.reply.emit(left ? `Yes! ${left} more to find.` : this.step().done);
    if (!left) this.solved.emit();
  }
}
