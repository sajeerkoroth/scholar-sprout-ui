import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, input, linkedSignal, output, signal } from '@angular/core';
import { components } from '../../core/api/schema';
import { Lane, moveMs, RaceTrack, RUN_MS } from './race-track';

type Fraction = components['schemas']['MissionFraction'];

/** As it is written, and how far along the track that is. */
export const written = (f: Fraction) => `${f.run}/${f.parts}`;
export const share = (f: Fraction) => f.run / f.parts;

/** How near both flags must be for the robot to say so. */
const NEAR = 0.09;

/**
 * Two robots each run a fraction of the track (docs#157). `where`: the child puts a flag for each, then sees where they
 * stop; no guess is wrong. `who`: the child picks who goes further with the half line on the track, and a wrong pick
 * leads to another race, because the first one has shown its answer.
 */
@Component({
  selector: 'app-step-race',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RaceTrack],
  template: `
    @if (step().ask === 'where') {
      <p class="count">Blue {{ written(race().blue) }} · Yellow {{ written(race().yellow) }}</p>
      <div class="track">
        <app-race-track [lanes]="lanes()" [half]="false" />
        @for (name of names; track name; let i = $index) {
          <input type="range" min="0" max="100" [value]="flags()[i] * 100" [class.second]="i === 1" [disabled]="ran()"
                 [attr.aria-label]="'Your flag for ' + name" (input)="put(i, $event)" />
        }
      </div>
      <div class="go"><button type="button" class="tap" [disabled]="ran() || moved().size < 2" (click)="runGuess()">Run the race!</button></div>
    } @else {
      <div class="go">
        <button type="button" class="tap" [disabled]="ran()" (click)="pick('blue')">Blue {{ written(race().blue) }}</button>
        <button type="button" class="tap" [disabled]="ran()" (click)="pick('yellow')">Yellow {{ written(race().yellow) }}</button>
      </div>
      <app-race-track [lanes]="lanes()" />
      @if (missed()) {
        <div class="go"><button type="button" class="tap" (click)="another()">New race</button></div>
      }
    }
  `,
  styleUrl: './activity.scss',
  styles: `
    .track { position: relative; }
    /* The slider lies unseen over its lane; the flag shows its place. Two lanes of 75px at the bottom. */
    input { position: absolute; inset-inline: 0; inset-block-end: 75px; inline-size: 100%; block-size: 75px; margin: 0; opacity: 0; cursor: grab;
      touch-action: pan-y; }
    input.second { inset-block-end: 0; }
    input::-webkit-slider-thumb { inline-size: 44px; block-size: 75px; }
    input::-moz-range-thumb { inline-size: 44px; block-size: 75px; border: 0; }
    .track:has(input:focus-visible) { outline: 3px solid var(--ss-ink); outline-offset: 2px; border-radius: var(--ss-radius); }
  `,
})
export class StepRace {
  readonly step = input.required<components['schemas']['MissionRaceStep']>();
  readonly reply = output<string>();
  readonly solved = output<void>();

  protected readonly names = ['Blue', 'Yellow'];
  protected readonly written = written;
  private readonly index = linkedSignal(() => (this.step(), 0));
  protected readonly race = computed(() => this.step().races[this.index()]);
  protected readonly flags = signal([0.12, 0.12]);
  protected readonly moved = signal<ReadonlySet<number>>(new Set());
  protected readonly ran = signal(false);
  protected readonly missed = signal(false);
  protected readonly lanes = computed<Lane[]>(() => [this.race().blue, this.race().yellow].map((f, i) => ({
    at: this.ran() ? share(f) : 0,
    label: this.ran() ? written(f) : undefined,
    flag: this.step().ask === 'where' ? this.flags()[i] : undefined,
  })));
  private timer?: ReturnType<typeof setTimeout>;

  constructor() {
    inject(DestroyRef).onDestroy(() => clearTimeout(this.timer));
  }

  protected put(i: number, e: Event) {
    const at = Number((e.target as HTMLInputElement).value) / 100;
    this.flags.update((all) => all.map((x, k) => (k === i ? at : x)));
    this.moved.update((m) => new Set(m).add(i));
  }

  protected runGuess() {
    this.run(() => {
      const [b, y] = this.flags(), { blue, yellow } = this.race();
      const blueWins = share(blue) > share(yellow), winner = blueWins ? 'Blue' : 'Yellow';
      const near = Math.abs(b - share(blue)) < NEAR && Math.abs(y - share(yellow)) < NEAR;
      const order = b !== y && b > y === blueWins;
      this.finish(near ? 'Wow, both flags are very close!' : order ? `You knew ${winner} would win!` : `Surprise! ${winner} went further.`);
    });
  }

  protected pick(who: 'blue' | 'yellow') {
    this.run(() => {
      const { blue, yellow } = this.race();
      const [won, lost] = share(blue) > share(yellow) ? [blue, yellow] : [yellow, blue];
      if (this.race()[who] === won) {
        this.finish(`Yes! ${written(won)} is past the half, and ${written(lost)} is before it.`);
      } else {
        this.missed.set(true);
        this.reply.emit('Look where they stopped. Which one got past the half line? Now try that thinking on a new race.');
      }
    });
  }

  protected another() {
    this.missed.set(false);
    this.ran.set(false);
    this.index.update((i) => (i + 1) % this.step().races.length);
    this.reply.emit(`Blue runs ${written(this.race().blue)}. Yellow runs ${written(this.race().yellow)}. Is each one past the half? Who goes further?`);
  }

  private run(then: () => void) {
    this.ran.set(true);
    this.timer = setTimeout(then, moveMs(RUN_MS));
  }

  private finish(says: string) {
    this.reply.emit(`${says} ${this.step().done}`);
    this.solved.emit();
  }
}
