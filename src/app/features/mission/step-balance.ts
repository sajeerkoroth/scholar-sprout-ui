import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { components } from '../../core/api/schema';
import { range } from './mission-text';

/** A see-saw: add light things, or take them away, until it is flat. */
@Component({
  selector: 'app-step-balance',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="saw" role="img" [attr.aria-label]="label()">
      <div class="beam" [style.transform]="'rotate(' + tilt() + 'deg)'">
        <span class="side">@for (i of range(step().count); track i) {<i>{{ step().left }}</i>}</span>
        <span class="side">@for (i of range(added()); track i) {<i>{{ step().right }}</i>}</span>
      </div>
      <div class="foot"></div>
    </div>
    <p class="count" role="status">{{ added() }} {{ step().right }}</p>
    <div class="go">
      <button type="button" class="tap" [disabled]="flat() || !added()" (click)="change(-1)"
              [attr.aria-label]="'Take away one ' + step().right">− {{ step().right }}</button>
      <button type="button" class="tap" [disabled]="flat() || added() >= most()" (click)="change(1)"
              [attr.aria-label]="'Add one ' + step().right">+ {{ step().right }}</button>
    </div>
  `,
  styleUrl: './activity.scss',
  styles: `
    .saw { display: grid; justify-items: center; padding-block: 1.5rem 0; overflow: hidden; }
    .beam { display: flex; align-items: flex-end; gap: 10%; inline-size: 92%; min-block-size: 6rem;
      border-block-end: 8px solid var(--ss-blue); border-radius: 4px; transform-origin: 50% 100%; transition: transform 0.4s; }
    .side { flex: 1; display: flex; flex-wrap: wrap-reverse; justify-content: center; }
    i { font-style: normal; font-size: 1.8rem; line-height: 1.15; }
    .foot { border: 1.5rem solid transparent; border-block-start: 0; border-block-end: 2.5rem solid var(--ss-slate); }
    @media (prefers-reduced-motion: reduce) { .beam { transition: none; } }
  `,
})
export class StepBalance {
  readonly step = input.required<components['schemas']['MissionBalanceStep']>();
  readonly solved = output<void>();

  protected readonly added = signal(0);
  private readonly needed = computed(() => this.step().count * this.step().each);
  protected readonly most = computed(() => this.needed() + 3);
  protected readonly flat = computed(() => this.added() === this.needed());
  /** Down on the right is positive; the nearer to flat, the smaller. */
  protected readonly tilt = computed(() => Math.max(-1, Math.min(1, (this.added() - this.needed()) / this.needed())) * 10);
  protected readonly label = computed(() => {
    const s = this.step();
    const state = this.flat() ? 'It is flat.' : this.tilt() < 0 ? 'The left side is down.' : 'The right side is down.';
    return `A see-saw with ${s.count} ${s.left} on the left and ${this.added()} ${s.right} on the right. ${state}`;
  });
  protected readonly range = range;

  protected change(by: number) {
    this.added.update((n) => n + by);
    if (this.flat()) this.solved.emit();
  }
}
