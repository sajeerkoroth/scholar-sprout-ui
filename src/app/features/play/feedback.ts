import { ChangeDetectionStrategy, Component, computed, effect, inject, input, OnDestroy, output, signal } from '@angular/core';
import { AttemptResult, ServedItem } from '../../core/api/practice.service';
import { SpeechService } from '../../core/speech/speech.service';
import { Star } from '../stars/star';

const CELEBRATE_MS = 1600;
const CHEERS = ['Great job!', 'You got it!', 'Brilliant!', 'Super!'];

/**
 * S8 feedback. Correct: a short, skippable celebration and the points the server awarded.
 * Not yet: the hint first, then (on tap) the explanation. Gentle words, no red crosses.
 * The dictation word is never shown as text, not even here.
 */
@Component({
  selector: 'app-feedback',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Star],
  template: `
    @if (result().correct) {
      <button type="button" class="panel yes" (click)="next.emit()" aria-live="assertive">
        <app-star class="star" />
        <span class="big">{{ cheer() }}</span>
        @if (result().pointsAwarded > 0) {
          <span class="pts">+{{ result().pointsAwarded }} {{ result().pointsAwarded === 1 ? 'point' : 'points' }}</span>
        }
        <span class="skip">Tap to go on</span>
      </button>
    } @else {
      <section class="panel soft" aria-live="assertive">
        <p class="big">Nearly! Let's look together.</p>
        <p class="hint"><strong>Clue:</strong> {{ result().feedback.hint }}</p>
        @if (why() && itemType() === 'DICTATION') {
          <!-- The explanation names the word, so a dictation item reads it aloud instead of showing it. -->
          <button type="button" class="tap" [disabled]="!speech.available()" (click)="hearWhy()">🔊 Hear why</button>
        } @else if (why()) {
          <p class="why">{{ result().feedback.explanation }}</p>
          @if (showAnswer()) {
            <p class="why">The answer is <strong>{{ result().feedback.correctAnswer }}</strong>.</p>
          }
        }
      </section>
    }
  `,
  styles: `
    .panel { display: flex; flex-direction: column; align-items: center; gap: 0.5rem; inline-size: 100%;
      box-sizing: border-box; padding: 1.25rem; border-radius: var(--ss-radius-lg); border: 0; font: inherit; color: var(--ss-ink);
      text-align: center; }
    .yes { background: var(--ss-green-soft); cursor: pointer; }
    .soft { background: var(--ss-sun-soft); }
    .star { font-size: 4rem; animation: pop 0.5s ease-out; }
    .big { font-size: 1.6rem; font-weight: 700; margin: 0; }
    .pts { font-size: 1.3rem; font-weight: 700; color: var(--ss-green); }
    .skip { font-size: 0.9rem; color: var(--ss-slate); }
    .hint, .why { font-size: 1.2rem; margin: 0; }
    @keyframes pop { from { transform: scale(0.3); opacity: 0; } to { transform: scale(1); opacity: 1; } }
    @media (prefers-reduced-motion: reduce) { .star { animation: none; } }
  `,
})
export class Feedback implements OnDestroy {
  readonly result = input.required<AttemptResult>();
  readonly itemType = input.required<ServedItem['type']>();
  /** Wrong answers: false shows the hint only, true adds the explanation. */
  readonly why = input(false);
  /** Correct answers move on by themselves after a short celebration (or a tap). */
  readonly next = output<void>();

  protected readonly speech = inject(SpeechService);
  protected readonly cheer = signal(CHEERS[Math.floor(Math.random() * CHEERS.length)]);
  protected readonly showAnswer = computed(
    () => this.itemType() !== 'DICTATION' && !!this.result().feedback.correctAnswer,
  );
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    effect(() => {
      clearTimeout(this.timer);
      if (this.result().correct) this.timer = setTimeout(() => this.next.emit(), CELEBRATE_MS);
    });
  }

  protected hearWhy() {
    this.speech.speak(this.result().feedback.explanation);
  }

  ngOnDestroy() {
    clearTimeout(this.timer);
  }
}
