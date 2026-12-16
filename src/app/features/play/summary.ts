import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { SessionSummary } from '../../core/api/practice.service';

/** S9 summary: the points the server says this session earned, the items done, then Done or One more. */
@Component({
  selector: 'app-summary',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="sum" aria-labelledby="sum-title">
      <span class="trophy" aria-hidden="true">🏆</span>
      <h1 id="sum-title">{{ summary().complete ? 'Daily Mix done!' : 'Well done!' }}</h1>
      <p class="pts"><strong>{{ total() }}</strong> {{ total() === 1 ? 'point' : 'points' }}</p>
      @if (summary().bonusPoints > 0) {
        <p class="note">including a {{ summary().bonusPoints }}-point Daily Mix bonus</p>
      }
      <p class="done">{{ summary().attempts }} {{ summary().attempts === 1 ? 'question' : 'questions' }} done ·
        {{ summary().correct }} right</p>
      <div class="go">
        <button type="button" class="tap primary" (click)="done.emit()">Done</button>
        <button type="button" class="tap" (click)="again.emit()">One more</button>
      </div>
    </section>
  `,
  styles: `
    .sum { text-align: center; padding-block: 1rem; }
    .trophy { font-size: 4rem; }
    h1 { margin: 0.25rem 0 0.75rem; font-size: 1.8rem; color: var(--ss-blue); }
    .pts { font-size: 1.4rem; margin: 0; }
    .pts strong { font-size: 3rem; color: var(--ss-green); }
    .note { margin: 0.25rem 0 0; color: var(--ss-teal); }
    .done { color: var(--ss-slate); font-size: 1.1rem; }
    .go { display: grid; gap: 0.75rem; margin-block-start: 1.5rem; }
  `,
})
export class Summary {
  readonly summary = input.required<SessionSummary>();
  readonly done = output<void>();
  readonly again = output<void>();

  /** Shown as the API reports it: answer points plus any Daily Mix bonus, nothing computed here. */
  protected readonly total = computed(() => this.summary().pointsAwarded + this.summary().bonusPoints);
}
