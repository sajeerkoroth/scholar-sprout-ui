import { ChangeDetectionStrategy, Component, computed, input, linkedSignal, output, signal } from '@angular/core';
import { components } from '../../core/api/schema';
import { AnswerNumber } from '../play/answer-number';
import { range } from './mission-text';

const rowsOf = (n: number) => `${n} ${n === 1 ? 'row' : 'rows'}`;

/** A way to put the two parts together, never a count. */
export function thinkSum(a: number, b: number, take: boolean) {
  const units = b % 10, tens = b - units;
  if (take) return tens && units ? `Take ${tens} away from ${a} first. Then take away ${units} more.` : `Take ${b} away from ${a}.`;
  if (tens && units) return `Add the tens first: ${a} + ${tens} = ${a + tens}. Then add ${units}.`;
  const gap = 10 - a % 10;
  return !tens && a % 10 && b > gap ? `${a} + ${gap} = ${a + gap}. Then add ${b - gap} more.` : `Start at ${a} and add ${b}.`;
}

/** A way to find a few rows from fewer rows. */
export function thinkRows(r: number, of: number) {
  return r % 2 ? `${rowsOf(r - 1)} of ${of} make ${(r - 1) * of}. Add one more ${of}.` : `${rowsOf(r / 2)} of ${of} ${r === 2 ? 'makes' : 'make'} ${(r / 2) * of}. Double it.`;
}

/**
 * Works out rows × of from a known fact: add rows, double them, or take some away (docs#154). Rows are plain strips, so
 * there is nothing to count one by one. With `picture: false` the sum comes first and the rows only as help.
 */
@Component({
  selector: 'app-step-rows',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AnswerNumber],
  template: `
    <p class="goal">{{ step().rows }} × {{ step().of }} = {{ right() ? all() : '?' }}</p>

    @if (shown()) {
      <div class="floor" role="img" [attr.aria-label]="label()">
        @if (!helper()) {
          <div class="group plain">
            @for (r of range(step().rows); track r) { <span class="strip">{{ strip() }}</span> }
          </div>
          <p class="side"><span>{{ rowsOf(step().rows) }}</span></p>
        } @else {
          <div class="group">
            @for (r of range(least()); track r) { <span class="strip">{{ strip() }}</span> }
          </div>
          <p class="side"><span>{{ rowsOf(least()) }}</span><b>{{ take() ? (right() ? all() : '?') : a() }}</b></p>
          <div class="group" [class.more]="!take()" [class.gone]="take()">
            @for (r of range(rest()); track r) { <span class="strip">{{ strip() }}</span> }
          </div>
          <p class="side"><span>{{ take() ? 'take away' : 'add' }} {{ rowsOf(rest()) }}</span><b>{{ asksRest() ? '?' : b() }}</b></p>
        }
      </div>
    }

    @if (right()) {
      @if (shown()) { <p class="count">{{ a() }} {{ take() ? '−' : '+' }} {{ b() }} = {{ all() }}</p> }
    } @else if (shown() && !helper()) {
      <div class="facts" role="group" aria-label="Facts that can help">
        @for (k of step().known; track k) {
          <button type="button" class="tap" (click)="pick(k)">{{ k }} × {{ step().of }} = {{ k * step().of }}</button>
        }
      </div>
    } @else {
      @if (shown()) {
        @if (take()) { <p class="count soft">{{ helper() }} × {{ step().of }} = {{ a() }}</p> }
        <p class="count ask">{{ asksRest() ? rest() + ' × ' + step().of : a() + (take() ? ' − ' : ' + ') + b() }} = ?</p>
      }
      <app-answer-number [(value)]="typed" />
      <div class="go">
        @if (!shown()) { <button type="button" class="tap" (click)="help()">Help me</button> }
        <button type="button" class="tap" [disabled]="!typed()" (click)="check()">Check</button>
      </div>
    }
  `,
  styleUrl: './activity.scss',
  styles: `
    .goal { margin: 0; text-align: center; font-size: 1.75rem; font-weight: 700; line-height: 1.2; }
    .floor { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 6px 0.75rem; inline-size: 100%; max-inline-size: 26rem; margin-inline: auto; }
    .group { display: grid; gap: 3px; }
    .strip { display: grid; place-items: center; box-sizing: border-box; block-size: 20px; border: 2px solid var(--ss-blue); border-radius: 6px;
      background: var(--ss-blue); color: #fff; font-size: 14px; font-weight: 700; line-height: 1; }
    .strip:empty { block-size: 14px; }
    .plain .strip { border-color: var(--ss-line-strong); background: var(--ss-blue-soft); color: var(--ss-ink); }
    .more .strip { border-color: var(--ss-star-edge); background: var(--ss-sun); color: var(--ss-ink); }
    .gone .strip { border-color: var(--ss-coral); border-style: dashed; background: #fff; color: var(--ss-ink); text-decoration: line-through; }
    .side { display: grid; align-content: center; min-inline-size: 5.5rem; margin: 0; padding-inline-start: 0.5rem; line-height: 1.2;
      border-inline-start: 3px solid var(--ss-ink); }
    .side b { font-size: 1.3rem; }
    .ask { font-size: 1.5rem; }
    .facts { display: grid; gap: 0.6rem; }
    .facts .tap { font-size: 1.3rem; }
  `,
})
export class StepRows {
  readonly step = input.required<components['schemas']['MissionRowsStep']>();
  readonly reply = output<string>();
  readonly solved = output<void>();

  protected readonly range = range;
  protected readonly rowsOf = rowsOf;

  protected readonly shown = linkedSignal(() => this.step().picture !== false);
  /** Rows of the fact in use; 0 until the child picks one. */
  protected readonly helper = linkedSignal(() => (this.step().known.length === 1 ? this.step().known[0] : 0));
  private readonly restDone = signal(false);
  protected readonly typed = signal('');
  protected readonly right = signal(false);
  private readonly misses = signal(0);

  protected readonly all = computed(() => this.step().rows * this.step().of);
  protected readonly take = computed(() => this.helper() > this.step().rows);
  protected readonly rest = computed(() => Math.abs(this.step().rows - this.helper()));
  protected readonly least = computed(() => Math.min(this.step().rows, this.helper()));
  protected readonly a = computed(() => this.helper() * this.step().of);
  protected readonly b = computed(() => this.rest() * this.step().of);
  /** The other rows are asked first, unless they are one row or the same again. */
  protected readonly asksRest = computed(() => !this.restDone() && this.rest() !== 1 && this.rest() !== this.helper());
  /** Many rows are drawn thinner, without the number in each. */
  protected readonly strip = computed(() => (Math.max(this.step().rows, this.helper()) > 10 ? '' : this.step().of));
  protected readonly label = computed(() => {
    const { rows, of } = this.step();
    if (!this.helper()) return `${rowsOf(rows)} of ${of}`;
    return `${rowsOf(this.helper())} of ${of} make ${this.a()}. ${this.take() ? 'Take away' : 'Add'} ${rowsOf(this.rest())}.`;
  });

  protected help() {
    this.showRows('');
  }

  protected pick(k: number) {
    this.helper.set(k);
    this.misses.set(0);
    this.reply.emit(this.nextThing());
  }

  protected check() {
    const v = Number(this.typed());
    this.typed.set('');
    if (!this.shown()) {
      if (v === this.all()) this.finish();
      else this.showRows(`Not ${v}. `);
    } else if (this.asksRest()) {
      if (v === this.b()) {
        this.restDone.set(true);
        this.misses.set(0);
        this.reply.emit(this.take() ? `Yes, ${v}! Now take it away from ${this.a()}.` : `Yes, ${v}! Now put the two parts together.`);
      } else {
        this.reply.emit(`Not ${v}. ${thinkRows(this.rest(), this.step().of)}`);
      }
    } else if (v === this.all()) {
      this.finish();
    } else {
      this.misses.update((n) => n + 1);
      this.reply.emit(this.think(v));
    }
  }

  private finish() {
    this.right.set(true);
    this.solved.emit();
  }

  private showRows(before: string) {
    this.shown.set(true);
    this.typed.set(''); // the question changes, so half an answer must not stay
    this.reply.emit(before + (this.helper() ? `${rowsOf(this.helper())} of ${this.step().of} make ${this.a()}. ${this.nextThing()}` : 'Which fact can help you?'));
  }

  private nextThing() {
    const r = this.rest();
    if (this.take()) return r === 1 ? 'That is one row too many. Take it away.' : `That is ${r} rows too many. How many in those ${r} rows?`;
    if (r === this.helper()) return 'The same again. Double it!';
    return r === 1 ? 'Just one more row!' : `${r} more rows to go. How many in those ${r} rows?`;
  }

  /** What the mistake shows first, then a way to think. */
  private think(v: number) {
    const a = this.a(), { of } = this.step();
    if (this.misses() === 1) {
      if (!this.take() && v <= a) return `${v} is too small. ${rowsOf(this.helper())} already make ${a}.`;
      if (!this.take() && v === a + this.rest()) return `Not ${v}. Each new row has ${of} in it, not 1.`;
      if (this.take() && v >= a) return `${v} is too big. We need fewer than ${a}.`;
    }
    return `Not ${v}. ${thinkSum(a, this.b(), this.take())}`;
  }
}
