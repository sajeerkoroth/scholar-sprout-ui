import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { components } from '../../core/api/schema';
import { AnswerNumber } from '../play/answer-number';
import { range } from './mission-text';

const TEN = range(10);
const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/**
 * Tens on strings and loose ones, with the written sum beside them (docs#154). Adding: thread 10 loose ones and tie
 * them into a ten. Taking away: open a ten when there are too few loose ones. Then the child types what is left.
 */
@Component({
  selector: 'app-step-garland',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AnswerNumber],
  template: `
    <div class="both">
      <div class="things" role="img" [attr.aria-label]="label()">
        @for (t of range(tens() + tensGone()); track t) {
          <span class="string" [class.gone]="t >= tens()" [class.new]="adding() && ready() && t === tens() - 1">
            @for (i of ten; track i) { <i>{{ step().icon }}</i> }
          </span>
        }
        @if (!adding() || ready()) {
          <span class="loose">
            @for (i of range(ones() + onesGone()); track i) { <i [class.gone]="i >= ones()">{{ step().icon }}</i> }
          </span>
        }
      </div>
      <table class="sum">
        <caption class="hide">The written sum</caption>
        <thead><tr><td></td><th scope="col">T</th><th scope="col">O</th></tr></thead>
        <tbody>
          <tr class="small"><td></td><td>{{ smallTens() }}</td><td>{{ smallOnes() }}</td></tr>
          <tr><td></td><td [class.cut]="opened()">{{ digit(step().start, 1) }}</td><td [class.cut]="opened()">{{ digit(step().start, 0) }}</td></tr>
          <tr><td>{{ adding() ? '+' : '−' }}</td><td>{{ digit(step().change, 1) }}</td><td>{{ digit(step().change, 0) }}</td></tr>
          <tr class="answer"><td></td><td>{{ right() ? digit(answer(), 1) : '' }}</td><td>{{ right() ? digit(answer(), 0) : '' }}</td></tr>
        </tbody>
      </table>
    </div>

    @if (adding() && !ready()) {
      <div class="pick" role="group" aria-label="Loose ones">
        @for (i of range(ones()); track i) {
          <button type="button" [class.on]="threaded().has(i)" [class.second]="i >= step().start % 10"
                  [attr.aria-pressed]="threaded().has(i)" [attr.aria-label]="'Loose one ' + (i + 1)" (click)="thread(i)">{{ step().icon }}</button>
        }
      </div>
      <div class="string making" aria-hidden="true">
        @for (i of ten; track i) { <i [class.empty]="i >= threaded().size">{{ i < threaded().size ? step().icon : '' }}</i> }
      </div>
      <p class="count" role="status">{{ threaded().size }} on the string</p>
      <div class="go"><button type="button" class="tap" [disabled]="!threaded().size" (click)="tie()">Tie a ten</button></div>
    } @else if (!ready()) {
      <p class="count" role="status">{{ inWords() }}</p>
      <div class="go">
        <button type="button" class="tap" [disabled]="onesGone()" (click)="takeOnes()">Take {{ count(step().change % 10, 'one', 'ones') }}</button>
        @if (changeTens()) {
          <button type="button" class="tap" [disabled]="tensGone()" (click)="takeTens()">Take {{ count(changeTens(), 'ten', 'tens') }}</button>
        }
      </div>
      <div class="go"><button type="button" class="tap" [disabled]="opened()" (click)="open()">Open a ten</button></div>
    } @else if (!right()) {
      <app-answer-number [(value)]="typed" />
      <div class="go"><button type="button" class="tap" [disabled]="!typed()" (click)="check()">Check</button></div>
    } @else {
      <p class="count">{{ step().start }} {{ adding() ? '+' : '−' }} {{ step().change }} = {{ answer() }}</p>
    }
  `,
  styleUrl: './activity.scss',
  styles: `
    i { font-style: normal; }
    .both { display: flex; align-items: flex-start; justify-content: space-evenly; gap: 0.5rem; }
    .things { min-inline-size: 0; display: grid; gap: 5px; justify-items: start; }
    /* px: ten things must fit on one string beside the sum at 375px, whatever the band's text size. */
    .string, .loose { display: grid; grid-template-columns: repeat(10, 17px); font-size: 13px; line-height: 22px; text-align: center; }
    .string { border-radius: var(--ss-radius-full); background: linear-gradient(var(--ss-star-edge), var(--ss-star-edge)) center / 100% 2px no-repeat; }
    .string.new { background-color: var(--ss-sun-soft); outline: 2px solid var(--ss-star-edge); }
    .gone { opacity: 0.25; }
    .sum { flex: none; border-collapse: collapse; font-size: 1.5rem; font-weight: 700; line-height: 1.25; text-align: center; }
    .sum th { font-size: 0.9rem; color: var(--ss-slate); }
    .sum td { min-inline-size: 1.4rem; padding: 0; }
    .sum .small td { block-size: 1.4rem; font-size: 1.05rem; color: var(--ss-blue); }
    .sum .cut { text-decoration: line-through; text-decoration-color: var(--ss-coral); }
    .sum .answer td { block-size: 2rem; border-block-start: 3px solid var(--ss-ink); color: var(--ss-green); }
    .hide { position: absolute; inline-size: 1px; block-size: 1px; overflow: hidden; clip-path: inset(50%); }
    .pick { display: grid; grid-template-columns: repeat(auto-fill, minmax(46px, 1fr)); gap: 6px; }
    .pick button { block-size: 46px; padding: 0; border: 2px solid var(--ss-line-strong); border-radius: var(--ss-radius);
      background: #fff; font-size: 24px; line-height: 1; cursor: pointer; touch-action: manipulation; }
    .pick .second { background: var(--ss-sun-soft); }
    .pick .on { border-style: dashed; opacity: 0.35; }
    .making { justify-self: center; grid-template-columns: repeat(10, 26px); font-size: 20px; line-height: 30px; }
    .making .empty { block-size: 22px; align-self: center; margin-inline: 2px; border: 2px dashed var(--ss-line-strong); border-radius: 50%;
      box-sizing: border-box; background: #fff; }
    @media (min-width: 768px) and (max-width: 1023px) {
      .things .string, .loose { grid-template-columns: repeat(10, 28px); font-size: 21px; line-height: 32px; }
    }
  `,
})
export class StepGarland {
  readonly step = input.required<components['schemas']['MissionGarlandStep']>();
  readonly reply = output<string>();
  readonly solved = output<void>();

  protected readonly ten = TEN;
  protected readonly range = range;
  protected readonly count = count;

  protected readonly threaded = signal<ReadonlySet<number>>(new Set());
  private readonly tied = signal(false);
  protected readonly opened = signal(false);
  protected readonly onesGone = signal(0);
  protected readonly tensGone = signal(0);
  protected readonly typed = signal('');
  protected readonly right = signal(false);
  private readonly misses = signal(0);

  protected readonly adding = computed(() => this.step().op === 'add');
  protected readonly changeTens = computed(() => Math.floor(this.step().change / 10));
  private readonly startTens = computed(() => Math.floor(this.step().start / 10));
  protected readonly answer = computed(() => this.step().start + (this.adding() ? 1 : -1) * this.step().change);

  /** Tens and ones on screen now, without what was taken away. */
  protected readonly tens = computed(() => this.adding()
    ? this.startTens() + this.changeTens() + (this.tied() ? 1 : 0)
    : this.startTens() - (this.opened() ? 1 : 0) - this.tensGone());
  protected readonly ones = computed(() => this.adding()
    ? this.step().start % 10 + this.step().change % 10 - (this.tied() ? 10 : 0)
    : this.step().start % 10 + (this.opened() ? 10 : 0) - this.onesGone());
  /** Tied, or everything taken away: time for the answer. */
  protected readonly ready = computed(() => this.adding() ? this.tied() : this.onesGone() > 0 && this.tensGone() === this.changeTens());

  protected readonly inWords = computed(() => `${count(this.tens(), 'ten', 'tens')} and ${count(this.ones(), 'one', 'ones')}`);
  /** Once the child has to answer, the picture must not say it. */
  protected readonly label = computed(() => this.ready() && !this.right() ? 'Strings of ten and loose ones' : this.inWords());

  /** The small numbers above the sum: the ten carried, or the ten opened. */
  protected readonly smallTens = computed(() => this.tied() ? '1' : this.opened() ? `${this.startTens() - 1}` : '');
  protected readonly smallOnes = computed(() => this.opened() ? `${this.step().start % 10 + 10}` : '');

  protected digit(n: number, place: 0 | 1) {
    return place === 0 ? `${n % 10}` : n >= 10 ? `${Math.floor(n / 10)}` : '';
  }

  protected thread(i: number) {
    const next = new Set(this.threaded());
    if (!next.delete(i)) {
      if (next.size === 10) {
        this.reply.emit('The string has 10 already. That makes a ten. Tie it!');
        return;
      }
      next.add(i);
    }
    this.threaded.set(next);
  }

  protected tie() {
    const n = this.threaded().size;
    if (n < 10) {
      this.reply.emit(`You have ${n} on the string. A ten needs 10. How many more?`);
      return;
    }
    this.tied.set(true);
    this.reply.emit('You tied a new ten! It goes with the tens. How many are there now?');
  }

  protected open() {
    this.opened.set(true);
    this.reply.emit(`You opened a ten. Now there are ${this.ones()} loose ones.`);
  }

  protected takeOnes() {
    const need = this.step().change % 10;
    if (this.ones() < need) {
      this.reply.emit(`We need to take ${need}, but only ${this.ones()} ${this.ones() === 1 ? 'is' : 'are'} loose. Where can we get more?`);
      return;
    }
    this.onesGone.set(need);
    this.afterTaking();
  }

  protected takeTens() {
    this.tensGone.set(this.changeTens());
    this.afterTaking();
  }

  private afterTaking() {
    if (this.ready()) this.reply.emit('You took them all away. How many are left?');
  }

  protected check() {
    const v = Number(this.typed());
    this.typed.set('');
    if (v === this.answer()) {
      this.right.set(true);
      this.solved.emit();
      return;
    }
    this.misses.update((n) => n + 1);
    this.reply.emit(this.think(v));
  }

  /** What the mistake shows, then a way to think; the numbers come only at the second miss. */
  private think(v: number) {
    const { start, change } = this.step();
    if (this.misses() > 1) {
      if (!this.tens()) return 'No tens are left. Count only the loose ones.';
      return `${count(this.tens(), 'ten makes', 'tens make')} ${this.tens() * 10}. Then ${this.ones() ? `add the ${count(this.ones(), 'loose one', 'loose ones')}` : 'there are no loose ones'}.`;
    }
    if (this.adding() && v === this.answer() - 10) return `${v} forgets the new ten you tied. Count all the strings again.`;
    if (!this.adding() && v === this.answer() + 10) return `${v} forgets that you opened a ten. Count the strings that are left.`;
    if (!this.adding() && v % 10 === change % 10 - start % 10 && v % 10 !== this.answer() % 10) return `Not ${v}. Look at the loose ones after you opened the ten. How many are left?`;
    return `Not ${v}. Count the strings in tens first. Then count on the loose ones.`;
  }
}
