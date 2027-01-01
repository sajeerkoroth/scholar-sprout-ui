import { ChangeDetectionStrategy, Component, computed, effect, inject, input, OnDestroy, output, signal } from '@angular/core';
import { MediaUrlPipe } from '../../core/api/media-url';
import { AttemptResult, ServedItem } from '../../core/api/practice.service';
import { SpeechService } from '../../core/speech/speech.service';
import { Star } from '../stars/star';

const CELEBRATE_MS = 1600;
const CHEERS = ['Great job!', 'You got it!', 'Brilliant!', 'Super!'];

/** The words of the right answer; empty when it is a picture alone, whose alt text the server sends as the answer (docs#184). */
export const rightWords = ({ feedback: f }: AttemptResult) => (f.correctAnswer === f.correctMedia?.alt ? '' : (f.correctAnswer ?? ''));

/**
 * S8 feedback. Correct: a short, skippable celebration and the points the server awarded.
 * Not yet: the hint first, then (on tap) the explanation. Gentle words, no red crosses.
 * The dictation word is never shown as text, not even here.
 */
@Component({
  selector: 'app-feedback',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Star, MediaUrlPipe],
  template: `
    @if (result().correct) {
      <button type="button" class="panel yes" (click)="next.emit()" aria-live="assertive">
        <app-star class="star" />
        <span class="big">{{ cheer() }}</span>
        @if (result().pointsAwarded > 0) {
          <span class="pts">+{{ result().pointsAwarded }} {{ result().pointsAwarded === 1 ? 'point' : 'points' }}</span>
        }
        @if (result().late) {
          <span>The time was over, so this one does not count.</span>
        }
        @if (auto()) {
          <span class="skip">Tap to go on</span>
        }
      </button>
    } @else {
      <section class="panel" aria-live="assertive">
        <p class="big">Nearly! Let's look together.</p>
        <p class="hint"><strong>Clue:</strong> {{ result().feedback.hint }}</p>
        <button type="button" class="tap" [disabled]="!speech.available()" (click)="speech.speak(result().feedback.hint)">🔊 Hear the clue</button>
        <!-- The explanation names the word, so a dictation item only reads it aloud and never shows it. -->
        @if (why() && itemType() !== 'DICTATION') {
          <p class="why">{{ result().feedback.explanation }}</p>
          @if (showAnswer()) {
            <p class="why">The answer is @if (rightWords(); as words) {<strong>{{ words }}</strong>.} @else {this one:}</p>
            @if (result().feedback.correctMedia; as m) {
              <img [src]="m.url | mediaUrl" [alt]="m.alt" />
            }
          }
        }
        @if (why()) {
          <button type="button" class="tap" [disabled]="!speech.available()" (click)="hearWhy()">🔊 Hear why</button>
        }
      </section>
    }
  `,
  styleUrl: './panel.scss',
  styles: `
    .panel.yes { cursor: pointer; }
    .star { font-size: 4rem; animation: pop 0.5s ease-out; }
    .pts { padding: 0.25rem 1rem; border-radius: var(--ss-radius-full); background: var(--ss-green); color: #fff; font-weight: 700; }
    .skip { font-size: 0.9rem; color: var(--ss-slate); }
    @keyframes pop { from { transform: scale(0.3); opacity: 0; } to { transform: scale(1); opacity: 1; } }
    @media (prefers-reduced-motion: reduce) { .star { animation: none; } }
  `,
})
export class Feedback implements OnDestroy {
  readonly result = input.required<AttemptResult>();
  readonly itemType = input.required<ServedItem['type']>();
  /** Wrong answers: false shows the hint only, true adds the explanation. */
  readonly why = input(false);
  /** False when there is something to read below, so a right answer waits for Next (docs#179). */
  readonly auto = input(true);
  /** Correct answers move on by themselves after a short celebration (or a tap). */
  readonly next = output<void>();

  protected readonly speech = inject(SpeechService);
  protected readonly cheer = signal(CHEERS[Math.floor(Math.random() * CHEERS.length)]);
  protected readonly showAnswer = computed(
    () => this.itemType() !== 'DICTATION' && !!this.result().feedback.correctAnswer,
  );
  protected readonly rightWords = computed(() => rightWords(this.result()));
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    effect(() => {
      clearTimeout(this.timer);
      if (this.result().correct && this.auto()) this.timer = setTimeout(() => this.next.emit(), CELEBRATE_MS);
    });
  }

  protected hearWhy() {
    this.speech.speak(this.result().feedback.explanation);
  }

  ngOnDestroy() {
    clearTimeout(this.timer);
  }
}
