import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, input, output, signal } from '@angular/core';
import { components } from '../../core/api/schema';
import { MissionPics } from './mission-pics';
import { range } from './mission-text';
import { moveMs, RaceTrack, RUN_MS } from './race-track';

const MOST_PARTS = 12;

/** Build a fraction and run it; the step is done when enough different ones stop exactly on the half line (docs#157). */
@Component({
  selector: 'app-step-halves',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MissionPics, RaceTrack],
  template: `
    <app-race-track [lanes]="[{ at: at(), label: at() ? name() : undefined }]" />
    <app-mission-pics [pics]="[{ type: 'bar', parts: parts(), shaded: run() }]" />
    <div class="make">
      <span>Parts to run</span>
      <button type="button" class="tap" aria-label="One part less to run" [disabled]="busy() || run() <= 1" (click)="set(run() - 1, parts())">−</button>
      <b>{{ run() }}</b>
      <button type="button" class="tap" aria-label="One part more to run" [disabled]="busy() || run() >= parts()" (click)="set(run() + 1, parts())">+</button>
      <span>Parts in all</span>
      <button type="button" class="tap" aria-label="One part less in all" [disabled]="busy() || parts() <= 2" (click)="set(run(), parts() - 1)">−</button>
      <b>{{ parts() }}</b>
      <button type="button" class="tap" aria-label="One part more in all" [disabled]="busy() || parts() >= most" (click)="set(run(), parts() + 1)">+</button>
    </div>
    <p class="found" role="status" [attr.aria-label]="'Found ' + found().length + ' of ' + step().find">
      @for (i of range(step().find); track i) { <span [class.got]="found()[i]">{{ found()[i] ?? '?' }}</span> }
    </p>
    <div class="go"><button type="button" class="tap" [disabled]="busy()" (click)="go()">Run!</button></div>
  `,
  styleUrl: './activity.scss',
  styles: `
    app-mission-pics { padding-inline: 22px; }
    .make { display: grid; grid-template-columns: auto repeat(3, auto); align-items: center; justify-content: center; gap: 0.5rem 0.75rem; }
    .make .tap { font-size: 1.5rem; padding: 0; }
    .make b { min-inline-size: 2.2rem; text-align: center; font-size: 1.9rem; line-height: 1; }
    .found { display: flex; justify-content: center; gap: 0.6rem; margin: 0; }
    .found span { display: grid; place-items: center; min-inline-size: 3.25rem; block-size: 2.75rem; border: 2px dashed var(--ss-line-strong);
      border-radius: var(--ss-radius); font-size: 1.2rem; font-weight: 700; }
    .found .got { border: 2px solid var(--ss-green); background: var(--ss-green-soft); }
  `,
})
export class StepHalves {
  readonly step = input.required<components['schemas']['MissionHalvesStep']>();
  readonly reply = output<string>();
  readonly solved = output<void>();

  protected readonly most = MOST_PARTS;
  protected readonly range = range;
  protected readonly run = signal(1);
  protected readonly parts = signal(3);
  protected readonly at = signal(0);
  protected readonly busy = signal(false);
  protected readonly found = signal<string[]>([]);
  protected readonly name = computed(() => `${this.run()}/${this.parts()}`);
  private timer?: ReturnType<typeof setTimeout>;

  constructor() {
    inject(DestroyRef).onDestroy(() => clearTimeout(this.timer));
  }

  /** A new fraction starts from the start line again. */
  protected set(run: number, parts: number) {
    this.at.set(0);
    this.parts.set(parts);
    this.run.set(Math.min(run, parts));
  }

  protected go() {
    this.busy.set(true);
    this.at.set(this.run() / this.parts());
    this.timer = setTimeout(() => this.stopped(), moveMs(RUN_MS));
  }

  private stopped() {
    this.busy.set(false);
    const run = this.run(), parts = this.parts(), name = this.name();
    if (2 * run !== parts) {
      const where = `${name} stops ${2 * run < parts ? 'before' : 'past'} the half.`;
      this.reply.emit(parts % 2 ? `${where} Can you share ${parts} parts into two equal groups?` : `${where} How many of the ${parts} parts would be half of them?`);
    } else if (this.found().includes(name)) {
      this.reply.emit(`${name} works, and you have it already. Change how many parts there are in all.`);
    } else {
      this.found.update((all) => [...all, name]);
      if (this.found().length === this.step().find) {
        this.reply.emit(`You found ${this.found().join(', ')}! ${this.step().done}`);
        this.solved.emit();
      } else if (this.found().length < this.step().find) {
        this.reply.emit(`Yes! ${name} stops exactly on the half. Can you find a different one?`);
      } else {
        this.reply.emit(`Yes! ${name} works too.`);
      }
    }
  }
}
