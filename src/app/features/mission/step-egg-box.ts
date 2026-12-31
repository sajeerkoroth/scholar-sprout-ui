import { NgTemplateOutlet } from '@angular/common';
import {
  afterNextRender, ChangeDetectionStrategy, Component, computed, DestroyRef, ElementRef, inject, Injector, input, OnInit, output, signal,
} from '@angular/core';
import { components } from '../../core/api/schema';
import { range } from './mission-text';

type Phase = 'fill' | 'ask' | 'moving' | 'place' | 'open' | 'takeOnes' | 'ones' | 'takeTens' | 'tens' | 'done';

const TEN = range(10);
const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
/** How far a finger moves before a tap becomes a drag, and how near the box an egg may be dropped (px). */
const DRAG = 10;
const NEAR = 24;

/**
 * Tens as egg boxes and ones as loose eggs, with the written sum beside them (docs#154; it replaced the garland).
 * Adding: is there a ten? Fill a box with 10 loose eggs; it closes and goes to the tens, and is the small 1 in the sum.
 * Taking away: open a box when there are too few loose eggs. Then the child writes the ones, and the tens.
 * `help` fades the pictures: the child fills the box, the box fills itself, or numbers only.
 */
@Component({
  selector: 'app-step-egg-box',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgTemplateOutlet],
  template: `
    <ng-template #eggPic let-white="white">
      <svg viewBox="0 0 40 48" aria-hidden="true" [class.white]="white">
        <path class="shell" d="M20 3c9 0 16 15 16 25S29 45 20 45 4 38 4 28 11 3 20 3z" />
        <path class="shade" d="M34 22c1 3 1 4 1 6 0 10-7 16-15 16-6 0-11-3-14-9 12 6 25 2 28-13z" />
        <ellipse cx="14" cy="16" rx="3.5" ry="6" fill="#fff" opacity=".65" transform="rotate(20 14 16)" />
      </svg>
    </ng-template>
    <ng-template #boxPic>
      <svg viewBox="0 0 100 46" preserveAspectRatio="none" aria-hidden="true">
        <path d="M4 22h92l-5 20q-1 3-4 3H13q-3 0-4-3z" fill="#1f7f7b" />
        <path d="M10 3h80q4 0 5 4l4 15q0 4-4 4H5q-4 0-4-4L5 7q1-4 5-4z" fill="#3fb3ad" />
        <rect x="33" y="9" width="34" height="27" rx="7" fill="#fff" />
        <text x="50" y="30" text-anchor="middle">10</text>
      </svg>
    </ng-template>
    <ng-template #egg let-i="i">
      <button type="button" class="egg" [attr.data-egg]="i" [class.gone]="taken(i)" [disabled]="!movable()"
              [attr.aria-label]="eggName(i)" (pointerdown)="down($event)" (pointermove)="move($event)"
              (pointerup)="up($event, i)" (pointercancel)="up($event, i)" (click)="click($event, i)">
        <ng-container [ngTemplateOutlet]="eggPic" [ngTemplateOutletContext]="{ white: adding() && i >= startOnes() }" />
      </button>
    </ng-template>

    <div class="both">
      <table class="sum">
        <caption class="hide">The written sum</caption>
        <thead><tr><td></td><th scope="col" class="t">T</th><th scope="col" class="o">O</th></tr></thead>
        <tbody>
          <tr class="small">
            <td></td>
            @if (phase() === 'place') {
              <td><button type="button" aria-label="Above the tens" (click)="place(true)"></button></td>
              <td><button type="button" aria-label="Above the ones" (click)="place(false)"></button></td>
            } @else {
              <td><span [class.new]="carried() && phase() === 'ones'">{{ smallTens() }}</span></td><td>{{ smallOnes() }}</td>
            }
          </tr>
          <tr><td></td><td class="t" [class.cut]="opened()">{{ digit(step().start, 1) }}</td><td class="o" [class.cut]="opened()">{{ digit(step().start, 0) }}</td></tr>
          <tr><td>{{ adding() ? '+' : '−' }}</td><td class="t">{{ digit(step().change, 1) }}</td><td class="o">{{ digit(step().change, 0) }}</td></tr>
          <tr class="answer"><td></td><td [class.now]="phase() === 'tens'">{{ tensDigit() }}</td><td [class.now]="phase() === 'ones'">{{ onesDigit() }}</td></tr>
        </tbody>
      </table>

      <div class="ask">
        <p class="count">{{ prompt() }}</p>
        @switch (phase()) {
          @case ('ask') {
            <button type="button" class="tap" (click)="decide(true)">Yes</button>
            <button type="button" class="tap" (click)="decide(false)">No</button>
          }
          @case ('takeOnes') { <button type="button" class="tap" (click)="takeOnes()">Take {{ count(changeOnes(), 'egg', 'eggs') }}</button> }
          @case ('takeTens') { <button type="button" class="tap" (click)="takeTens()">Take {{ count(changeTens(), 'box', 'boxes') }}</button> }
          @case ('ones') { <ng-container [ngTemplateOutlet]="keys" /> }
          @case ('tens') { <ng-container [ngTemplateOutlet]="keys" /> }
        }
        @if (!pictures() && phase() !== 'done') { <button type="button" class="tap" (click)="showEggs()">Show the eggs</button> }
      </div>
    </div>
    <ng-template #keys>
      <div class="keys" role="group" aria-label="Number keypad">
        @for (k of [1, 2, 3, 4, 5, 6, 7, 8, 9, 0]; track k) { <button type="button" class="tap" (click)="key(k)">{{ k }}</button> }
      </div>
    </ng-template>

    @if (pictures()) {
      <div class="farm">
        <div class="side tens" role="group" aria-label="Tens">
          <b aria-hidden="true">Tens</b>
          <div class="boxes" [class.many]="boxes() > 5">
            @for (t of range(boxes()); track t) {
              @if (phase() === 'open') {
                <button type="button" class="box" [attr.aria-label]="'Open box ' + (t + 1)" (click)="open($event)"><ng-container [ngTemplateOutlet]="boxPic" /></button>
              } @else {
                <span class="box" role="img" aria-label="Box of 10" [class.gone]="t >= boxes() - boxesTaken()"><ng-container [ngTemplateOutlet]="boxPic" /></span>
              }
            }
          </div>
        </div>
        <div class="side ones" role="group" aria-label="Ones">
          <b aria-hidden="true">Ones</b>
          @for (g of groups(); track $index) {
            <div class="group">
              @for (i of g; track i) {
                <span class="home">@if (!box().includes(i)) { <ng-container [ngTemplateOutlet]="egg" [ngTemplateOutletContext]="{ i }" /> }</span>
              }
            </div>
          }
          @if (tray()) {
            <div class="tray" [class.full]="box().length === 10 && adding()" [class.away]="sliding()">
              @for (s of ten; track s) {
                <span class="slot">@if (box()[s] !== undefined) { <ng-container [ngTemplateOutlet]="egg" [ngTemplateOutletContext]="{ i: box()[s] }" /> }</span>
              }
              @if (closed()) { <span class="lid"><ng-container [ngTemplateOutlet]="boxPic" /></span> }
            </div>
            @if (adding()) { <p class="full-count" role="status">{{ box().length }} of 10</p> }
          }
        </div>
      </div>
    }
  `,
  styleUrl: './activity.scss',
  styles: `
    /* px: the sum, the keys and ten eggs must fit at 375px, whatever the band's text size. */
    .both { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 12px; align-items: start; }
    .sum { border-collapse: collapse; font-size: 32px; font-weight: 700; line-height: 38px; text-align: center; }
    .sum th { font-size: 16px; line-height: 20px; }
    .sum td { inline-size: 42px; padding: 0; }
    .sum td:first-child { inline-size: 20px; }
    .sum .t, .small td { color: var(--ss-blue); }
    .sum .o { color: var(--ss-star-edge); }
    .small td { block-size: 44px; font-size: 21px; line-height: 36px; }
    .small span { display: block; border-radius: var(--ss-radius-sm); }
    .small .new { background: var(--ss-sun); color: var(--ss-ink); animation: pop 0.5s ease-out; }
    .small button { box-sizing: border-box; inline-size: 42px; block-size: 44px; padding: 0; border: 3px dashed var(--ss-blue);
      border-radius: var(--ss-radius-sm); background: var(--ss-blue-soft); cursor: pointer; touch-action: manipulation; }
    .sum .cut { text-decoration: line-through; text-decoration-color: var(--ss-coral); }
    .answer td { box-sizing: border-box; block-size: 46px; border-block-start: 3px solid var(--ss-ink); color: var(--ss-green); }
    .answer .now { background: var(--ss-blue-soft); box-shadow: inset 0 0 0 3px var(--ss-blue); }
    .hide { position: absolute; inline-size: 1px; block-size: 1px; overflow: hidden; clip-path: inset(50%); }
    .ask { display: grid; gap: 8px; min-inline-size: 0; }
    .ask .count { font-size: 19px; line-height: 1.3; }
    .ask .tap { padding-inline: 8px; font-size: 20px; font-weight: 700; }
    .keys { display: grid; grid-template-columns: repeat(3, 1fr); gap: 7px; }
    .keys .tap { min-inline-size: 0; min-block-size: 52px; padding: 0; font-size: 24px; }
    .keys .tap:last-child { grid-column: 2; }

    .farm { scroll-margin-block-end: 120px; /* the Next bar */ display: grid; grid-template-columns: 76px minmax(0, 1fr); border-radius: var(--ss-radius-md); }
    .side { display: grid; align-content: start; gap: 8px; min-inline-size: 0; padding: 6px 6px 10px; }
    .side b { text-align: center; font-size: 16px; }
    .tens { border-radius: var(--ss-radius-md) 0 0 var(--ss-radius-md); background: var(--ss-blue-soft); color: var(--ss-blue); }
    .ones { border-radius: 0 var(--ss-radius-md) var(--ss-radius-md) 0; background: var(--ss-sun-soft); color: var(--ss-star-edge); }
    svg { display: block; inline-size: 100%; block-size: 100%; pointer-events: none; }
    text { font: 700 21px sans-serif; fill: var(--ss-blue-dark); }
    .shell { fill: #e39a5d; stroke: #a8632c; stroke-width: 2; }
    .shade { fill: #c97c3f; }
    .white .shell { fill: #fffdf7; stroke: #b99a68; }
    .white .shade { fill: #eadfc6; }
    .boxes { display: grid; justify-items: center; gap: 6px; }
    .boxes.many { grid-template-columns: 1fr 1fr; gap: 6px 3px; }
    .box { display: block; inline-size: 100%; max-inline-size: 110px; aspect-ratio: 100 / 46; }
    button.box { box-sizing: border-box; block-size: 46px; min-inline-size: 0; aspect-ratio: auto; padding: 4px 3px; border: 2px dashed var(--ss-blue);
      border-radius: var(--ss-radius-sm); background: #fff; cursor: pointer; touch-action: manipulation; }
    .group { display: grid; grid-template-columns: repeat(5, minmax(0, 54px)); justify-content: center; }
    .home, .slot { display: block; aspect-ratio: 46 / 48; }
    .egg { display: block; inline-size: 100%; block-size: 100%; padding: 1px 3px; border: 0; border-radius: 50%; background: none; cursor: grab;
      touch-action: none; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; -webkit-tap-highlight-color: transparent; }
    .egg.held { position: relative; z-index: 2; cursor: grabbing; }
    .gone { opacity: 0.2; }
    .tray { position: relative; justify-self: center; box-sizing: border-box; inline-size: 100%; max-inline-size: 320px; display: grid;
      grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 2px; padding: 6px; border-block-end: 6px solid #1c716d;
      border-radius: var(--ss-radius-md); background: #2f9a95; }
    .tray.full { outline: 4px solid var(--ss-sun); }
    .tray.away { visibility: hidden; }
    .slot { border-radius: 50%; background: #1f7f7b; }
    .lid { position: absolute; inset: 0 0 -6px; transform-origin: top; animation: lid 0.5s ease-in; }
    .full-count { margin: 0; text-align: center; font-size: 18px; font-weight: 700; }
    @keyframes pop { 0% { transform: scale(0.2); } 70% { transform: scale(1.25); } 100% { transform: none; } }
    @keyframes lid { from { transform: scaleY(0); } to { transform: none; } }
    @media (prefers-reduced-motion: reduce) { .small .new, .lid { animation: none; } }
    @media (min-width: 480px) {
      .farm { grid-template-columns: 150px minmax(0, 1fr); }
      .side { padding: 10px 12px 14px; }
      .ask { max-inline-size: 320px; }
    }
  `,
})
export class StepEggBox implements OnInit {
  readonly step = input.required<components['schemas']['MissionGarlandStep']>();
  readonly reply = output<string>();
  readonly solved = output<void>();

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly injector = inject(Injector);
  private readonly still = typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  private readonly timers: ReturnType<typeof setTimeout>[] = [];

  protected readonly ten = TEN;
  protected readonly range = range;
  protected readonly count = count;

  protected readonly phase = signal<Phase>('ask');
  /** The eggs in the box, in order: filled by the child, or the 10 of an opened box. */
  protected readonly box = signal<readonly number[]>([]);
  protected readonly closed = signal(false);
  protected readonly sliding = signal(false);
  /** Adding: the full box is with the tens. */
  protected readonly carried = signal(false);
  /** The small 1 is in the sum. */
  private readonly small = signal(false);
  /** Taking away: a box is open. */
  protected readonly opened = signal(false);
  private readonly eggsTaken = signal(0);
  protected readonly boxesTaken = signal(0);
  protected readonly onesDigit = signal('');
  protected readonly tensDigit = signal('');
  /** Numbers only, but the child asked for the eggs or missed twice. */
  protected readonly shown = signal(false);
  private misses = 0;

  protected readonly adding = computed(() => this.step().op === 'add');
  private readonly help = computed(() => this.step().help ?? 'fill');
  protected readonly pictures = computed(() => this.help() !== 'numbers' || this.shown());
  protected readonly startOnes = computed(() => this.step().start % 10);
  private readonly startTens = computed(() => Math.floor(this.step().start / 10));
  protected readonly changeOnes = computed(() => this.step().change % 10);
  protected readonly changeTens = computed(() => Math.floor(this.step().change / 10));
  private readonly answer = computed(() => this.step().start + (this.adding() ? 1 : -1) * this.step().change);
  private readonly answerTens = computed(() => Math.floor(this.answer() / 10));
  /** Adding makes a new ten, or taking away has to open one. */
  private readonly regroup = computed(() => this.adding()
    ? this.startOnes() + this.changeOnes() > 9
    : this.startOnes() < this.changeOnes());

  protected readonly boxes = computed(() => this.adding()
    ? this.startTens() + this.changeTens() + (this.carried() || this.sliding() ? 1 : 0)
    : this.startTens() - (this.opened() ? 1 : 0));
  /** The loose eggs by where they came from; once a box is made, only those left. */
  protected readonly groups = computed(() => {
    const first = range(this.startOnes());
    if (!this.adding()) return [first];
    const second = range(this.changeOnes()).map((i) => i + this.startOnes());
    return this.carried() ? [[...first, ...second].filter((i) => !this.box().includes(i))] : [first, second];
  });
  protected readonly tray = computed(() => this.adding() ? !this.carried() : this.opened());
  protected readonly movable = computed(() => this.adding() && this.help() === 'fill' && (this.phase() === 'fill' || this.phase() === 'ask'));

  /** The small numbers above the sum: the new ten, or the ten opened. */
  protected readonly smallTens = computed(() => this.small() ? '1' : this.opened() ? `${this.startTens() - 1}` : '');
  protected readonly smallOnes = computed(() => this.opened() ? `${this.startOnes() + 10}` : '');

  protected readonly prompt = computed(() => {
    const eggs = this.pictures();
    switch (this.phase()) {
      case 'ask': return this.adding()
        ? eggs ? 'Do we have 10 loose eggs?' : `${this.startOnes()} + ${this.changeOnes()}. Do we have 10?`
        : `Do we have ${count(this.changeOnes(), eggs ? 'loose egg' : 'one', eggs ? 'loose eggs' : 'ones')} to take?`;
      case 'fill': return 'Fill the box! Tap the eggs.';
      case 'moving': return 'Watch the box!';
      case 'place': return 'Tap where the new ten goes.';
      case 'open': return 'Tap a box to open it.';
      case 'takeOnes': return 'Now take the eggs.';
      case 'takeTens': return 'Now take the tens.';
      case 'ones': return this.onesQuestion();
      case 'tens': return this.tensQuestion();
      case 'done': return `${this.step().start} ${this.adding() ? '+' : '−'} ${this.step().change} = ${this.answer()}`;
    }
  });

  constructor() {
    inject(DestroyRef).onDestroy(() => this.timers.forEach(clearTimeout));
  }

  ngOnInit() {
    // Two small numbers that make a ten: nothing to decide yet, just fill the box.
    const { start, change } = this.step();
    if (this.adding() && this.regroup() && this.help() === 'fill' && start < 10 && change < 10) this.phase.set('fill');
    this.showFarm();
  }

  protected digit(n: number, place: 0 | 1) {
    return place === 0 ? `${n % 10}` : n >= 10 ? `${Math.floor(n / 10)}` : '';
  }

  protected eggName(i: number) {
    const name = this.adding() ? `${i < this.startOnes() ? 'Brown' : 'White'} egg ${i + 1}` : `Egg ${i + 1}`;
    return this.taken(i) ? `${name}, taken` : this.box().includes(i) ? `${name}, in the box` : name;
  }

  protected taken(i: number) {
    const all = this.startOnes() + (this.opened() ? 10 : 0);
    return !this.adding() && i >= all - this.eggsTaken();
  }

  /** "Do we have 10?", or "Do we have enough to take?" */
  protected decide(yes: boolean) {
    const a = this.startOnes(), b = this.changeOnes();
    if (this.adding()) {
      if (yes !== this.regroup()) {
        this.reply.emit(yes ? `Count ${a} and ${b} together. Do you get to 10?` : `Count ${a} and ${b} together. Can they fill a box of 10?`);
      } else if (!yes) {
        this.write('ones', `Right! The box is not full, so there is no new ten. ${this.onesQuestion()}`);
      } else if (this.help() === 'fill') {
        this.phase.set('fill');
        this.reply.emit('Yes! Now fill the box. Tap an egg, or drag it.');
        this.showFarm();
      } else if (!this.pictures()) {
        this.box.set(TEN);
        this.carried.set(true);
        this.phase.set('place');
        this.reply.emit('Yes! 10 ones make 1 ten. Tap where the new ten goes.');
      } else {
        this.phase.set('moving');
        this.reply.emit('Yes! Watch the box.');
        this.showFarm();
        for (let k = 0; k < 10; k++) this.later(() => this.shift(k), this.still ? 0 : k * 170);
        this.later(() => this.full(), this.still ? 50 : 2000);
      }
      return;
    }
    if (yes === this.regroup()) {
      this.reply.emit(yes ? `Only ${a} ${a === 1 ? 'is' : 'are'} loose, and we take ${b}. Is that enough?` : `Look again. ${a} ${a === 1 ? 'is' : 'are'} loose, and we take ${b}.`);
    } else if (yes) {
      this.toTakeOnes('Right! There are enough. No box to open.');
    } else if (this.pictures()) {
      this.phase.set('open');
      this.reply.emit('Right, not enough! Tap a box to open it.');
      this.showFarm();
    } else {
      this.opened.set(true);
      this.box.set(TEN.map((i) => i + a));
      this.toTakeOnes(`Right! Open a ten. Now there are ${a + 10} ones.`);
    }
  }

  /** A box is opened: it comes to the ones as 10 eggs. */
  protected open(event: Event) {
    const from = (event.currentTarget as HTMLElement).getBoundingClientRect();
    this.opened.set(true);
    this.box.set(TEN.map((i) => i + this.startOnes()));
    this.toTakeOnes(`1 ten is 10 ones! Now there are ${this.startOnes() + 10} loose eggs.`);
    this.showFarm();
    this.glide('.tray', from, 700);
  }

  private toTakeOnes(words: string) {
    if (this.pictures() && this.changeOnes()) {
      this.phase.set('takeOnes');
      this.reply.emit(`${words} Take ${this.changeOnes()}.`);
    } else {
      this.write('ones', `${words} ${this.onesQuestion()}`);
    }
  }

  protected takeOnes() {
    this.eggsTaken.set(this.changeOnes());
    this.write('ones', this.onesQuestion());
  }

  protected takeTens() {
    this.boxesTaken.set(this.changeTens());
    this.write('tens', this.tensQuestion());
  }

  /** Numbers only: the picture as the sum stands now, with what was taken away faded. */
  protected showEggs() {
    this.shown.set(true);
    if (this.adding()) return;
    if (this.phase() === 'ones' || this.phase() === 'tens') this.eggsTaken.set(this.changeOnes());
    if (this.phase() === 'tens') this.boxesTaken.set(this.changeTens());
  }

  /** Where the new ten is written. */
  protected place(tens: boolean) {
    if (!tens) {
      this.reply.emit('That is the ones side. The new ten goes with the tens. Try again.');
      return;
    }
    this.small.set(true);
    this.write('ones', `Yes! It is a new ten, so it goes with the tens. ${this.onesQuestion()}`);
  }

  private write(phase: 'ones' | 'tens', words: string) {
    this.misses = 0;
    this.phase.set(phase);
    this.reply.emit(words);
  }

  private onesQuestion() {
    if (this.pictures()) return `How many loose eggs${this.regroup() || !this.adding() ? ' are left' : ''}?`;
    const a = this.startOnes(), b = this.changeOnes();
    if (!this.adding()) return `${a + (this.regroup() ? 10 : 0)} − ${b}. How many ones?`;
    return this.regroup() ? `${a} + ${b} is 1 ten and how many ones?` : `${a} + ${b}. How many ones?`;
  }

  private tensQuestion() {
    if (this.pictures()) return `How many boxes${this.adding() ? '' : ' are left'}?`;
    const a = this.startTens(), b = this.changeTens();
    return this.adding() ? `${this.regroup() ? '1 + ' : ''}${a} + ${b}. How many tens?` : `${a - (this.regroup() ? 1 : 0)} − ${b}. How many tens?`;
  }

  protected key(k: number) {
    const ones = this.phase() === 'ones';
    if (k !== (ones ? this.answer() % 10 : this.answerTens())) {
      this.misses++;
      if (!this.pictures() && this.misses > 1) {
        this.showEggs();
        this.reply.emit(`Here are the eggs. ${ones ? this.onesQuestion() : this.tensQuestion()}`);
      } else {
        this.reply.emit(ones ? this.thinkOnes(k) : this.thinkTens(k));
      }
      return;
    }
    if (!ones) {
      this.tensDigit.set(`${k}`);
      this.finish();
      return;
    }
    this.onesDigit.set(`${k}`);
    if (!this.answerTens()) this.finish();
    else if (!this.adding() && this.changeTens() && this.pictures()) {
      this.phase.set('takeTens');
      this.reply.emit(`Yes! Now take ${count(this.changeTens(), 'box', 'boxes')}.`);
    } else this.write('tens', `Yes! ${this.tensQuestion()}`);
  }

  private finish() {
    this.phase.set('done');
    this.solved.emit();
  }

  /** What the mistake shows, then a way to think; never the answer. */
  private thinkOnes(k: number) {
    if (this.adding() && this.regroup() && k === 1) return `The 1 is your new ten. It is on top already. ${this.onesQuestion()}`;
    if (!this.adding() && this.regroup() && k === this.changeOnes() - this.startOnes()) {
      return `Not ${k}. You opened a ten, so there were ${this.startOnes() + 10}. Take ${this.changeOnes()} from ${this.startOnes() + 10}.`;
    }
    return this.pictures() ? `Not ${k}. Touch each loose egg and count again.` : `Not ${k}. ${this.onesQuestion()}`;
  }

  private thinkTens(k: number) {
    if (this.adding() && this.regroup() && k === this.answerTens() - 1) return 'Do not forget the small 1. It is a ten too!';
    if (this.adding() && !this.regroup() && k === this.answerTens() + 1) return 'There is no new ten this time. Try again.';
    if (!this.adding() && this.regroup() && k === this.answerTens() + 1) return `${k} forgets that you opened a ten. Try again.`;
    return this.pictures() ? `Not ${k}. Count the boxes again.` : `Not ${k}. ${this.tensQuestion()}`;
  }

  /* Moving eggs: a tap or a drag, both ways. */

  private from: { x: number; y: number; id: number; dragged: boolean } | null = null;
  /** Taps count on pointerup; the click that follows is skipped. A click alone is a keyboard or a screen reader. */
  private lastUp = -Infinity;

  protected down(e: PointerEvent) {
    if (e.button || this.from || !this.movable()) return; // one egg at a time: a second finger only taps
    this.from = { x: e.clientX, y: e.clientY, id: e.pointerId, dragged: false };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  }

  protected move(e: PointerEvent) {
    if (this.from?.id !== e.pointerId) return;
    const x = e.clientX - this.from.x, y = e.clientY - this.from.y;
    if (!this.from.dragged && Math.hypot(x, y) < DRAG) return;
    this.from.dragged = true;
    const egg = e.currentTarget as HTMLElement;
    egg.classList.add('held');
    egg.style.transform = `translate(${x}px, ${y}px)`;
  }

  protected up(e: PointerEvent, i: number) {
    if (this.from?.id !== e.pointerId) return;
    const { dragged } = this.from;
    const egg = e.currentTarget as HTMLElement;
    const at = egg.getBoundingClientRect();
    this.from = null;
    this.lastUp = e.timeStamp;
    egg.classList.remove('held');
    egg.style.transform = '';
    if (e.type === 'pointerup' && (!dragged || this.overTray(e) !== this.box().includes(i))) this.moveEgg(i, at);
    else if (dragged) this.glide(`[data-egg="${i}"]`, at);
  }

  protected click(e: Event, i: number) {
    if (this.movable() && e.timeStamp - this.lastUp > 600) this.moveEgg(i);
  }

  private overTray(e: PointerEvent) {
    const r = this.host.querySelector('.tray')?.getBoundingClientRect();
    return !!r && e.clientX > r.left - NEAR && e.clientX < r.right + NEAR && e.clientY > r.top - NEAR && e.clientY < r.bottom + NEAR;
  }

  private moveEgg(i: number, at?: DOMRect) {
    if (!this.movable()) return;
    this.shift(i, at);
    if (this.box().length === 10) {
      this.phase.set('moving');
      this.reply.emit('10 eggs! The box is full.');
      this.showFarm();
      this.full();
    } else if (this.box().length === this.startOnes() + this.changeOnes()) {
      this.reply.emit('All the eggs are in, but the box is not full. Do we have 10?');
    }
  }

  /** Into the box, or back out of it. The egg is drawn again in its new place, so focus is put back too. */
  private shift(i: number, at?: DOMRect) {
    const egg = `[data-egg="${i}"]`;
    const old = this.host.querySelector<HTMLElement>(egg);
    const focused = !!old && old === document.activeElement;
    const from = at ?? old?.getBoundingClientRect();
    this.box.update((b) => b.includes(i) ? b.filter((x) => x !== i) : [...b, i]);
    if (from) this.glide(egg, from);
    if (focused) afterNextRender(() => this.host.querySelector<HTMLElement>(egg)?.focus({ preventScroll: true }), { injector: this.injector });
  }

  /** The lid closes, the box goes to the tens, and the small 1 is written. */
  private full() {
    const t = this.still ? [300, 600, 700] : [900, 1900, 3100];
    this.later(() => this.closed.set(true), t[0]);
    this.later(() => {
      const from = this.host.querySelector('.tray')?.getBoundingClientRect();
      this.sliding.set(true);
      if (from) this.glide('.boxes .box:last-child', from, 1100);
    }, t[1]);
    this.later(() => {
      this.carried.set(true);
      this.sliding.set(false);
      if (this.help() === 'fill') {
        this.small.set(true);
        this.write('ones', `10 ones make 1 ten! The small 1 is your new box. ${this.onesQuestion()}`);
      } else {
        this.phase.set('place');
        this.reply.emit('10 ones make 1 ten! Tap where the new ten goes in the sum.');
      }
    }, t[2]);
  }

  /** On a phone the eggs may be below the screen: brings them up, in the same frame as any scroll to the robot's words. */
  private showFarm() {
    afterNextRender(() => this.host.querySelector('.farm')?.scrollIntoView?.({ block: 'nearest' }), { injector: this.injector });
  }

  /** Moves an element from where it (or what it was) stood to its new place, once that is drawn. */
  private glide(selector: string, from: DOMRect, duration = 250) {
    if (this.still) return;
    afterNextRender(() => {
      const el = this.host.querySelector<HTMLElement>(selector);
      const to = el?.getBoundingClientRect();
      if (!el?.animate || !to?.width) return;
      const top = { position: 'relative', zIndex: 2, transformOrigin: '0 0' };
      el.animate([
        { ...top, transform: `translate(${from.left - to.left}px, ${from.top - to.top}px) scale(${from.width / to.width}, ${from.height / to.height})` },
        { ...top, transform: 'none' },
      ], { duration, easing: 'ease-in-out' });
    }, { injector: this.injector });
  }

  private later(f: () => void, ms: number) {
    this.timers.push(setTimeout(f, ms));
  }
}
