import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { MediaUrlPipe } from '../../core/api/media-url';
import { AnsweredItem } from '../../core/api/practice.service';
import { SpeechService } from '../../core/speech/speech.service';
import { rightWords } from './feedback';
import { Star } from '../stars/star';

/** A question answered in this session, as it was answered. */
export type PastAnswer = Pick<AnsweredItem, 'item' | 'response' | 'result'>;

/**
 * An earlier question opened from the points at the top (docs#138): the child's answer and the explanation, to look at only.
 * An answer counts once, so nothing here can be changed or sent. As in feedback, a dictation word is never shown
 * as text, so its answer is left out and its explanation is read aloud.
 */
@Component({
  selector: 'app-look-back',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Star, MediaUrlPipe],
  template: `
    <section class="panel" [class.yes]="past().result.correct">
      <p class="big">@if (past().result.correct) {<app-star /> You got it!} @else {Nearly!}</p>
      @if (past().item.type === 'DICTATION') {
        <button type="button" class="tap" [disabled]="!speech.available()" (click)="hearWhy()">🔊 Hear why</button>
      } @else {
        <p>Your answer: <strong>{{ answer() }}</strong></p>
        @if (picked()?.media; as m) {
          <img [src]="m.url | mediaUrl" [alt]="m.alt" />
        }
        @if (!past().result.correct && past().result.feedback.correctAnswer) {
          <p>The answer is @if (right(); as words) {<strong>{{ words }}</strong>.} @else {this one:}</p>
          @if (past().result.feedback.correctMedia; as m) {
            <img [src]="m.url | mediaUrl" [alt]="m.alt" />
          }
        }
        <p>{{ past().result.feedback.explanation }}</p>
      }
    </section>
  `,
  styleUrl: './panel.scss',
})
export class LookBack {
  readonly past = input.required<PastAnswer>();
  protected readonly speech = inject(SpeechService);

  protected readonly right = computed(() => rightWords(this.past().result));
  /** The option the child chose, on an MCQ. */
  protected readonly picked = computed(() => this.past().item.options?.find((o) => o.id === this.past().response));

  /** What the child saw: the option's words, or the number with its unit. */
  protected readonly answer = computed(() => {
    const { item, response } = this.past();
    if (item.type === 'MCQ') return this.picked()?.text ?? response;
    return item.unit ? `${response} ${item.unit}` : response;
  });

  protected hearWhy() {
    this.speech.speak(this.past().result.feedback.explanation);
  }
}
