import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { AttemptResult, ServedItem } from '../../core/api/practice.service';
import { SpeechService } from '../../core/speech/speech.service';

/** A question answered in this session, as it was answered. */
export interface PastAnswer {
  item: ServedItem;
  response: string;
  result: AttemptResult;
}

/**
 * An earlier question opened from the points at the top (docs#138): the child's answer and the explanation, to look at only.
 * An answer counts once, so nothing here can be changed or sent. As in feedback, a dictation word is never shown
 * as text, so its answer is left out and its explanation is read aloud.
 */
@Component({
  selector: 'app-look-back',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="panel" [class.yes]="past().result.correct">
      <p class="big">{{ past().result.correct ? '★ You got it!' : 'Nearly!' }}</p>
      @if (past().item.type === 'DICTATION') {
        <button type="button" class="tap" [disabled]="!speech.available()" (click)="hearWhy()">🔊 Hear why</button>
      } @else {
        <p>Your answer: <strong>{{ answer() }}</strong></p>
        @if (!past().result.correct && past().result.feedback.correctAnswer; as right) {
          <p>The answer is <strong>{{ right }}</strong>.</p>
        }
        <p>{{ past().result.feedback.explanation }}</p>
      }
    </section>
  `,
  styles: `
    .panel { display: grid; justify-items: center; gap: 0.5rem; padding: 1.25rem; border-radius: 1.25rem;
      background: #fff3d6; text-align: center; }
    .yes { background: #e8f6ec; }
    p { margin: 0; font-size: 1.2rem; overflow-wrap: anywhere; }
    .big { font-size: 1.6rem; font-weight: 700; }
  `,
})
export class LookBack {
  readonly past = input.required<PastAnswer>();
  protected readonly speech = inject(SpeechService);

  /** What the child saw: the option's words, or the number with its unit. */
  protected readonly answer = computed(() => {
    const { item, response } = this.past();
    if (item.type === 'MCQ') return item.options?.find((o) => o.id === response)?.text ?? response;
    return item.unit ? `${response} ${item.unit}` : response;
  });

  protected hearWhy() {
    this.speech.speak(this.past().result.feedback.explanation);
  }
}
