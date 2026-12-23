import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { components } from '../../core/api/schema';
import { range } from './mission-text';

/** The frog jumps along a number line, one equal jump for each tap. */
@Component({
  selector: 'app-step-jump',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="line" role="img" [attr.aria-label]="'Number line from 0 to ' + step().to + ', the frog is at ' + at()">
      <span class="frog" [style.inset-inline-start.%]="percent(jumps())">🐸</span>
      <span class="way" [style.inline-size.%]="percent(jumps())"></span>
      @for (t of ticks(); track t) {
        <span class="tick" [class.whole]="t % step().perUnit === 0" [style.inset-inline-start.%]="percent(t)">
          @if (t % step().perUnit === 0) { <b>{{ t / step().perUnit }}</b> }
        </span>
      }
    </div>
    <p class="count" role="status">{{ at() }}</p>
    <div class="go">
      <button type="button" class="tap" [disabled]="jumps() >= step().target" (click)="jump()">Jump!</button>
    </div>
  `,
  styleUrl: './activity.scss',
  styles: `
    .line { position: relative; block-size: 6.5rem; margin-inline: 1rem; }
    .line::before, .way { content: ''; position: absolute; inset-inline-start: 0; inset-block-start: 3.5rem; block-size: 4px;
      background: var(--ss-ink); }
    .line::before { inline-size: 100%; }
    .way { background: var(--ss-green); block-size: 8px; margin-block-start: -2px; transition: inline-size 0.3s; }
    .frog { position: absolute; inset-block-start: 0.75rem; font-size: 2rem; line-height: 1; transform: translateX(-50%);
      transition: inset-inline-start 0.3s; }
    .tick { position: absolute; inset-block-start: 3.2rem; inline-size: 2px; block-size: 0.9rem; margin-inline-start: -1px;
      background: var(--ss-ink); }
    .tick.whole { inset-block-start: 2.95rem; block-size: 1.4rem; inline-size: 4px; margin-inline-start: -2px; }
    .tick b { position: absolute; inset-block-start: 1.5rem; inset-inline-start: 50%; transform: translateX(-50%);
      font-size: 1.2rem; }
    @media (prefers-reduced-motion: reduce) { .frog, .way { transition: none; } }
  `,
})
export class StepJump {
  readonly step = input.required<components['schemas']['MissionJumpStep']>();
  readonly solved = output<void>();

  protected readonly jumps = signal(0);
  protected readonly ticks = computed(() => range(this.step().to * this.step().perUnit + 1));
  protected readonly at = computed(() => (this.jumps() ? `${this.jumps()}/${this.step().perUnit}` : '0'));

  protected percent(jumps: number) {
    return (100 * jumps) / (this.step().to * this.step().perUnit);
  }

  protected jump() {
    this.jumps.update((n) => n + 1);
    if (this.jumps() === this.step().target) this.solved.emit();
  }
}
