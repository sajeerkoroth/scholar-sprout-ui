import { ChangeDetectionStrategy, Component, computed, input, linkedSignal, output, signal } from '@angular/core';
import { components } from '../../core/api/schema';
import { FrogLine } from './frog-line';

const hopsOf = (n: number) => `${n} ${n === 1 ? 'hop' : 'hops'}`;
/** Little hops before the big one comes, on a `late` step. */
const LITTLE = 5;

/** The fewest hops of 10 and 1 over a distance; with hops back, one ten too many may be shorter. */
export function fewestHops(distance: number, back: boolean) {
  const tens = Math.floor(distance / 10), ones = distance % 10;
  return Math.min(tens + ones, back ? tens + 1 + 10 - ones : Infinity);
}

/** Hop the frog to the fly any way at all; the number of hops shows which way is quick (docs#157). */
@Component({
  selector: 'app-step-hop',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FrogLine],
  template: `
    <app-frog-line [from]="lineFrom()" [to]="lineTo()" [path]="path()" [fly]="step().to" />
    <p class="count" role="status">On {{ at() }}. {{ hopsOf(path().length - 1) }}.</p>
    <div class="go">
      @for (d of sizes(); track d) {
        <button type="button" class="tap" [disabled]="caught()" [attr.aria-label]="(d > 0 ? 'Hop on ' : 'Hop back ') + (d > 0 ? d : -d)" (click)="hop(d)">
          {{ d > 0 ? '+' + d : '−' + -d }}</button>
      }
    </div>
    <div class="go small">
      <button type="button" class="tap" [disabled]="caught() || path().length < 2" (click)="undo()">Undo</button>
      <button type="button" class="tap" [disabled]="path().length < 2" (click)="restart()">Start again</button>
    </div>
  `,
  styleUrl: './activity.scss',
  styles: `.go:not(.small) .tap { font-size: 1.6rem; } .small .tap { font-size: 1rem; }`,
})
export class StepHop {
  readonly step = input.required<components['schemas']['MissionHopStep']>();
  readonly reply = output<string>();
  readonly solved = output<void>();

  protected readonly hopsOf = hopsOf;
  protected readonly path = linkedSignal(() => [this.step().from]);
  protected readonly at = computed(() => this.path().at(-1)!);
  protected readonly caught = computed(() => this.at() === this.step().to);
  private readonly big = signal(false);
  protected readonly sizes = computed(() => [...(!this.step().late || this.big() ? [10] : []), 1, ...(this.step().back ? [-1] : [])]);
  protected readonly lineFrom = computed(() => Math.floor(this.step().from / 10) * 10);
  /** Room to hop past the fly. */
  protected readonly lineTo = computed(() => Math.ceil(this.step().to / 10) * 10 + 10);

  protected hop(d: number) {
    const next = this.at() + d, { to, late, back } = this.step();
    if (next < this.lineFrom() || next > this.lineTo()) {
      this.reply.emit('That hop goes off the line! Try a different one.');
      return;
    }
    this.path.update((p) => [...p, next]);
    if (next === to) this.arrive();
    else if (next > to && !back) this.reply.emit(`Too far! The fly is on ${to}. Tap Undo.`);
    else if (late && !this.big() && this.path().length > LITTLE) {
      this.big.set(true);
      this.reply.emit('So many little hops! Here is a big hop. It jumps 10.');
    }
  }

  protected undo() {
    this.path.update((p) => p.slice(0, -1));
  }

  protected restart() {
    this.path.set([this.step().from]);
  }

  private arrive() {
    const { from, to, late, back, fewest, done } = this.step();
    const n = this.path().length - 1, best = fewestHops(to - from, !!back);
    if (n === best || (late && !fewest)) this.reply.emit(done);
    else if (fewest) this.reply.emit(`You caught it in ${hopsOf(n)}! Now start again and try with only ${best}. How many tens fit between ${from} and ${to}?`);
    else {
      const past = best < fewestHops(to - from, false);
      this.reply.emit(`You caught it in ${hopsOf(n)}. There is a way with only ${best}! Start again${past ? ' and try hopping past the fly' : ''}, or go on.`);
    }
    if (!fewest || n === best) this.solved.emit();
  }
}
