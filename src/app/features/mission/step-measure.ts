import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { components } from '../../core/api/schema';
import { range } from './mission-text';

const GUESSES = 12;

/** Guess first (any guess is fine), then lay the units end to end until they reach the end of the thing. */
@Component({
  selector: 'app-step-measure',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="field">
      <div [style.inline-size.%]="scale() * 100">
        <div class="thing">{{ step().thing }}</div>
        @if (!guessing()) {
          <div class="units" role="img" [style.--n]="step().length" [style.--scale]="scale()"
               [attr.aria-label]="laid() + ' ' + step().unitName + ' laid along the ' + step().thing">
            @for (i of range(laid()); track i) {
              <span>{{ step().unit }}</span>
            }
          </div>
        }
      </div>
    </div>
    @if (guessing()) {
      <p class="count">How many {{ step().unitName }}? Tap your guess.</p>
      <div class="guesses" role="group" aria-label="Your guess">
        @for (n of range(${GUESSES}); track n) {
          <button type="button" class="tap" (click)="guess.set(n + 1)">{{ n + 1 }}</button>
        }
      </div>
    } @else {
      <p class="count" role="status">{{ laid() }} {{ step().unitName }}</p>
      @if (guess() !== null) {
        <p class="count soft">Your guess: {{ guess() }}</p>
      }
      <div class="go">
        <button type="button" class="tap" [disabled]="laid() >= step().length" (click)="lay()">Add {{ step().unit }}</button>
      </div>
    }
  `,
  styleUrl: './activity.scss',
  styles: `
    .field { container-type: inline-size; }
    .thing { box-sizing: border-box; padding: 0.75rem 0.25rem; border-radius: 0.4rem; background: var(--ss-teal); color: #fff;
      font-weight: 700; text-align: center; }
    .units { display: flex; block-size: 3rem; align-items: center; }
    .units span { box-sizing: border-box; inline-size: calc(100% / var(--n)); text-align: center;
      border-inline-end: 2px solid var(--ss-slate); font-size: min(2rem, calc(68cqi * var(--scale) / var(--n))); }
    .guesses { display: grid; grid-template-columns: repeat(4, 1fr); gap: 0.5rem; }
    .guesses .tap { min-inline-size: 0; padding-inline: 0; }
  `,
})
export class StepMeasure {
  readonly step = input.required<components['schemas']['MissionMeasureStep']>();
  /** Drawn width of the thing, 0–1 (thingScale). */
  readonly scale = input(1);
  readonly solved = output<void>();

  protected readonly guess = signal<number | null>(null);
  protected readonly guessing = computed(() => !!this.step().guess && this.guess() === null);
  protected readonly laid = signal(0);
  protected readonly range = range;

  protected lay() {
    this.laid.update((n) => n + 1);
    if (this.laid() === this.step().length) this.solved.emit();
  }
}
