import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { range } from './mission-text';

/** A number line on a pond: a frog, the hops it has made, and a fly (docs#157). Everything sits at 22px + share × (width − 44px). */
@Component({
  selector: 'app-frog-line',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="pond" role="img" [attr.aria-label]="'Number line from ' + from() + ' to ' + to() + '. Frog is on ' + path().at(-1) + ', the fly is on ' + fly() + '.'">
      <svg class="hops" viewBox="0 0 100 120" preserveAspectRatio="none">
        @for (h of hops(); track $index) { <path [attr.d]="h.d" [class.ten]="h.ten" [class.back]="h.back" /> }
      </svg>
      @for (n of ticks(); track n) {
        <span class="at tick" [class.ten]="n % 10 === 0" [style.--at]="share(n)">@if (n % 10 === 0) {<b>{{ n }}</b>}</span>
      }
      <span class="at fly" [style.--at]="share(fly())">
        <b>{{ fly() }}</b>
        <svg viewBox="0 0 32 28"><g fill="#fff" stroke="#1b1f3b" stroke-width="1.5"><ellipse cx="10" cy="9" rx="8" ry="6" /><ellipse cx="22" cy="9" rx="8" ry="6" /></g>
          <ellipse cx="16" cy="18" rx="7" ry="8" fill="#1b1f3b" /><circle cx="13" cy="16" r="2" fill="#fff" /><circle cx="19" cy="16" r="2" fill="#fff" /></svg>
      </span>
      <span class="at frog" [style.--at]="share(path().at(-1)!)">
        <svg viewBox="0 0 50 42"><ellipse cx="25" cy="38" rx="23" ry="4" fill="#237a3b" />
          <g fill="#6cc65f" stroke="#1d5b2b" stroke-width="2"><path d="M8 36c-6-3-5-12 2-13M42 36c6-3 5-12-2-13" /><ellipse cx="25" cy="25" rx="17" ry="12" /><circle cx="16" cy="11" r="7" /><circle cx="34" cy="11" r="7" /></g>
          <circle cx="17" cy="11" r="3" fill="#1b1f3b" /><circle cx="33" cy="11" r="3" fill="#1b1f3b" />
          <path d="M16 26q9 7 18 0" fill="none" stroke="#1d5b2b" stroke-width="2.5" stroke-linecap="round" /></svg>
      </span>
    </div>
  `,
  styles: `
    .pond { position: relative; block-size: 180px; overflow: hidden; border-radius: var(--ss-radius);
      background: linear-gradient(#7cc9c3 120px, #1f7f7b 120px); }
    .hops { position: absolute; inset-inline-start: 22px; inset-block-start: 0; inline-size: calc(100% - 44px); block-size: 120px; overflow: visible; }
    .hops path { fill: none; stroke: #fff; stroke-width: 3; vector-effect: non-scaling-stroke; }
    .hops .ten { stroke-width: 6; }
    .hops .back { stroke: #8a3a22; }
    .at { position: absolute; inset-inline-start: calc(22px + var(--at) * (100% - 44px)); inline-size: 0; }
    .tick { inset-block-start: 120px; block-size: 9px; border-inline-start: 2px solid #fff; margin-inline-start: -1px; }
    .tick.ten { block-size: 20px; border-inline-start-width: 4px; margin-inline-start: -2px; }
    .tick b { position: absolute; inset-block-start: 22px; transform: translateX(-50%); color: #fff; font-size: 18px; line-height: 1.4; }
    .frog, .fly { transition: inset-inline-start 0.32s; }
    .frog svg { position: absolute; inset-block-start: 80px; inset-inline-start: -25px; inline-size: 50px; block-size: 42px; }
    .fly svg { position: absolute; inset-block-start: 50px; inset-inline-start: -16px; inline-size: 32px; block-size: 28px; }
    .fly b { position: absolute; inset-block-start: 24px; transform: translateX(-50%); padding: 0 7px; border-radius: 9px; background: #fff; font-size: 18px; line-height: 1.4; }
    @media (prefers-reduced-motion: reduce) { .frog, .fly { transition: none; } }
  `,
})
export class FrogLine {
  /** The ends of the line, both tens. */
  readonly from = input.required<number>();
  readonly to = input.required<number>();
  /** Every number the frog has been on, the last one being where it is. */
  readonly path = input.required<number[]>();
  readonly fly = input.required<number>();

  protected readonly ticks = computed(() => range(this.to() - this.from() + 1).map((i) => i + this.from()));
  protected readonly hops = computed(() => this.path().slice(1).map((n, i) => {
    const before = this.path()[i], a = 100 * this.share(before), b = 100 * this.share(n), ten = Math.abs(n - before) > 1;
    return { d: `M${a} 118Q${(a + b) / 2} ${ten ? 10 : 88} ${b} 118`, ten, back: n < before };
  }));

  protected share(n: number) {
    return Math.max(0, Math.min(1, (n - this.from()) / (this.to() - this.from())));
  }
}
