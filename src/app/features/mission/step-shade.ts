import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { components } from '../../core/api/schema';
import { MissionPics } from './mission-pics';
import { range } from './mission-text';

/** Tap parts to colour or clear them, then Check. The bar to match is drawn just as wide, right above. */
@Component({
  selector: 'app-step-shade',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MissionPics],
  template: `
    @if (step().match; as m) {
      <app-mission-pics [pics]="[m]" />
    }
    @for (w of range(step().wholes ?? 1); track w) {
      <div class="whole" role="group" [attr.aria-label]="'Bar ' + (w + 1)">
        @for (p of range(step().parts); track p) {
          <button type="button" [class.on]="on().has(w * step().parts + p)" [disabled]="right()"
                  [attr.aria-pressed]="on().has(w * step().parts + p)" [attr.aria-label]="'Part ' + (p + 1)"
                  (click)="toggle(w * step().parts + p)"></button>
        }
      </div>
    }
    <p class="count" role="status">{{ on().size }}/{{ step().parts }}</p>
    <div class="go">
      <button type="button" class="tap" [disabled]="right() || !on().size" (click)="check()">Check</button>
    </div>
  `,
  styleUrl: './activity.scss',
  styles: `
    .whole { display: flex; box-sizing: border-box; block-size: calc(var(--ss-tap) + 4px); border: 2px solid var(--ss-ink);
      border-radius: 0.4rem; overflow: hidden; }
    .whole button { flex: 1; min-inline-size: 0; padding: 0; border: 0; border-radius: 0; background: #fff; cursor: pointer;
      touch-action: manipulation; -webkit-tap-highlight-color: transparent; }
    .whole button + button { border-inline-start: 2px solid var(--ss-ink); }
    .whole .on { background: var(--ss-sun); }
    .whole button:focus-visible { outline: 3px solid var(--ss-blue); outline-offset: -5px; }
  `,
})
export class StepShade {
  readonly step = input.required<components['schemas']['MissionShadeStep']>();
  readonly reply = output<string>();
  readonly solved = output<void>();

  protected readonly on = signal<ReadonlySet<number>>(new Set());
  private readonly checked = signal(false);
  protected readonly right = computed(() => this.checked() && this.on().size === this.step().target);
  protected readonly range = range;

  protected toggle(part: number) {
    this.checked.set(false);
    this.on.update((old) => {
      const next = new Set(old);
      if (!next.delete(part)) next.add(part);
      return next;
    });
  }

  protected check() {
    this.checked.set(true);
    if (this.right()) this.solved.emit();
    else if (this.on().size < this.step().target) this.reply.emit('Not enough yet. Tap some more parts.');
    else this.reply.emit('That is a bit too much. Tap a coloured part to clear it.');
  }
}
