import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, input, output, signal } from '@angular/core';
import { components } from '../../core/api/schema';
import { MissionPics } from './mission-pics';
import { moveMs, RaceTrack, RUN_MS } from './race-track';
import { share, written } from './step-race';

/** Before the half or past it? A first mistake gets a question to think about, a second the bar; the robot runs when it is right (docs#157). */
@Component({
  selector: 'app-step-sides',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MissionPics, RaceTrack],
  template: `
    <p class="ask">{{ written(now()) }}</p>
    <app-race-track [lanes]="[{ at: ran() ? share(now()) : 0, label: ran() ? written(now()) : undefined }]" />
    @if (misses() > 1) { <app-mission-pics [pics]="[{ type: 'bar', parts: now().parts, shaded: now().run }]" /> }
    @if (ran() && !last()) {
      <div class="go"><button type="button" class="tap" [disabled]="running()" (click)="another()">Next one</button></div>
    } @else {
      <div class="go">
        <button type="button" class="tap" [disabled]="ran()" (click)="pick(false)">Before half</button>
        <button type="button" class="tap" [disabled]="ran()" (click)="pick(true)">Past half</button>
      </div>
    }
  `,
  styleUrl: './activity.scss',
  styles: `
    .ask { margin: 0; text-align: center; font-size: 2.5rem; font-weight: 700; line-height: 1.1; }
    app-mission-pics { padding-inline: 22px; }
  `,
})
export class StepSides {
  readonly step = input.required<components['schemas']['MissionSidesStep']>();
  readonly reply = output<string>();
  readonly solved = output<void>();

  protected readonly written = written;
  protected readonly share = share;
  private readonly index = signal(0);
  protected readonly now = computed(() => this.step().fractions[this.index()]);
  protected readonly last = computed(() => this.index() === this.step().fractions.length - 1);
  protected readonly misses = signal(0);
  protected readonly ran = signal(false);
  protected readonly running = signal(false);
  private timer?: ReturnType<typeof setTimeout>;

  constructor() {
    inject(DestroyRef).onDestroy(() => clearTimeout(this.timer));
  }

  protected pick(past: boolean) {
    const { run, parts } = this.now();
    const isPast = 2 * run > parts;
    const half = `Half of ${parts} is ${parts % 2 ? `${(parts - 1) / 2} and a bit` : parts / 2}`;
    if (past !== isPast) {
      this.misses.update((n) => n + 1);
      this.reply.emit(this.misses() === 1
        ? `Think about the ${parts} parts. What is half of ${parts}? Is ${run} more than that, or less?`
        : `${half}. Now look at the ${run} coloured parts. Do they reach the middle?`);
      return;
    }
    this.ran.set(true);
    this.running.set(true);
    this.timer = setTimeout(() => {
      this.running.set(false);
      const why = `Yes! ${half}, and ${run} is ${isPast ? 'more' : 'less'}.`;
      this.reply.emit(this.last() ? `${why} ${this.step().done}` : why);
      if (this.last()) this.solved.emit();
    }, moveMs(RUN_MS));
  }

  protected another() {
    this.index.update((i) => i + 1);
    this.misses.set(0);
    this.ran.set(false);
    this.reply.emit(`Is ${written(this.now())} before the half or past it?`);
  }
}
