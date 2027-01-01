import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, input, output, signal } from '@angular/core';
import { components } from '../../core/api/schema';
import { AnswerNumber } from '../play/answer-number';
import { FrogLine } from './frog-line';
import { range } from './mission-text';
import { moveMs } from './race-track';

const HOP_MS = 420;

/** Say where the frog will land; then it hops, and the fly sits on the child's own answer (docs#157). */
@Component({
  selector: 'app-step-land',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AnswerNumber, FrogLine],
  template: `
    <p class="sum">{{ sum().from }} + {{ sum().change }} = {{ hopping() ? answer() : '?' }}</p>
    @if (hopping()) {
      <app-frog-line [from]="lineFrom()" [to]="lineTo()" [path]="path()" [fly]="answer()" />
      @if (missed()) {
        <div class="go"><button type="button" class="tap" (click)="another()">{{ step().sums.length > 1 ? 'Try a new one' : 'Try again' }}</button></div>
      }
    } @else {
      <app-answer-number [(value)]="typed" />
      <div class="go"><button type="button" class="tap" [disabled]="!typed()" (click)="go()">Hop!</button></div>
    }
  `,
  styleUrl: './activity.scss',
  styles: `.sum { margin: 0; text-align: center; font-size: 2rem; font-weight: 700; line-height: 1.2; }`,
})
export class StepLand {
  readonly step = input.required<components['schemas']['MissionLandStep']>();
  readonly reply = output<string>();
  readonly solved = output<void>();

  private readonly index = signal(0);
  protected readonly sum = computed(() => this.step().sums[this.index()]);
  protected readonly typed = signal('');
  protected readonly answer = signal(0);
  protected readonly hopping = signal(false);
  protected readonly missed = signal(false);
  protected readonly path = signal<number[]>([]);
  private readonly lands = computed(() => this.sum().from + this.sum().change);
  protected readonly lineFrom = computed(() => Math.floor(Math.min(this.sum().from, this.answer()) / 10) * 10);
  /** An answer past 100 sits at the end of the line. */
  protected readonly lineTo = computed(() => Math.floor(Math.max(this.lands(), Math.min(this.answer(), 99)) / 10) * 10 + 10);
  private timer?: ReturnType<typeof setTimeout>;

  constructor() {
    inject(DestroyRef).onDestroy(() => clearTimeout(this.timer));
  }

  protected go() {
    this.answer.set(Number(this.typed()));
    this.path.set([this.sum().from]);
    this.hopping.set(true);
    const { change } = this.sum();
    this.hopOn([...range(Math.floor(change / 10)).map(() => 10), ...range(change % 10).map(() => 1)]);
  }

  private hopOn([next, ...rest]: number[]) {
    this.timer = setTimeout(() => {
      if (!next) return this.landed();
      this.path.update((p) => [...p, p.at(-1)! + next]);
      this.hopOn(rest);
    }, moveMs(HOP_MS));
  }

  private landed() {
    const { from, change } = this.sum(), lands = this.lands(), gap = this.answer() - lands;
    if (!gap) {
      const tens = change - change % 10;
      const how = tens && tens < change ? `${from} + ${tens} = ${from + tens}, and ${change - tens} more is ${lands}.` : `${from} + ${change} = ${lands}.`;
      this.reply.emit(`Yum! ${how} ${this.step().done}`);
      this.solved.emit();
      return;
    }
    this.missed.set(true);
    const think = gap % 10 ? 'Hop the tens first, then count on the ones.' : 'Look at the tens. How many big hops did Frog do?';
    this.reply.emit(`Frog landed on ${lands}. Your fly was on ${this.answer()}. That is ${Math.abs(gap)} too ${gap > 0 ? 'far' : 'near'}. ${think}`);
  }

  protected another() {
    this.index.update((i) => (i + 1) % this.step().sums.length);
    this.typed.set('');
    this.hopping.set(false);
    this.missed.set(false);
    this.reply.emit(`Frog is on ${this.sum().from} and hops ${this.sum().change} more. Do the big hops in your head first. Where will Frog land?`);
  }
}
