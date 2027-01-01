import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { components } from '../../core/api/schema';
import { unmarked } from './mission-text';

/** Tap each word and see it change, with the changed letters marked; done when all have changed (docs#210). */
@Component({
  selector: 'app-step-change',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @for (w of words(); track $index) {
      <button type="button" class="tap" [class.changed]="changed().has($index)"
              [attr.aria-label]="changed().has($index) ? w.from + ', now ' + w.whole : null" (click)="change($index)">
        @if (changed().has($index)) {
          <span class="from">{{ w.from }} →</span>
          <span class="to">@for (p of w.parts; track $index) {@if (p.marked) {<mark>{{ p.text }}</mark>} @else {<span>{{ p.text }}</span>}}</span>
        } @else {
          <span class="to">{{ w.from }}</span>
        }
      </button>
    }
  `,
  styleUrl: './activity.scss',
  styles: `
    .tap { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: center; gap: 0 0.5rem; inline-size: 100%; }
    .from { font-weight: 400; }
    .from, .to { min-inline-size: 0; overflow-wrap: anywhere; }
    .to { font-size: 1.3rem; }
    .changed { border-color: var(--ss-green); background: var(--ss-green-soft); }
    mark { background: var(--ss-sun-soft); color: inherit; font-weight: 800; text-decoration: underline; text-decoration-thickness: 3px; text-underline-offset: 0.2em; }
  `,
})
export class StepChange {
  readonly step = input.required<components['schemas']['MissionChangeStep']>();
  readonly reply = output<string>();
  readonly solved = output<void>();

  protected readonly words = computed(() => this.step().words.map((w) => ({
    from: w.from,
    whole: unmarked(w.to),
    // "happ[ier]" splits into happ, ier and nothing: every second part stood in brackets.
    parts: w.to.split(/[[\]]/).map((text, i) => ({ text, marked: i % 2 === 1 })).filter((p) => p.text),
  })));
  protected readonly changed = signal<ReadonlySet<number>>(new Set());

  /** A changed word can be tapped again to hear it again. */
  protected change(i: number) {
    const { words, done } = this.step();
    const before = this.changed().size;
    this.changed.update((c) => new Set(c).add(i));
    const last = this.changed().size === words.length && before < words.length;
    this.reply.emit(last ? `${words[i].say} ${done}` : words[i].say);
    if (last) this.solved.emit();
  }
}
