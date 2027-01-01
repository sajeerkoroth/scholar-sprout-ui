import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { SessionSummary } from '../../core/api/practice.service';
import { GradeBandService } from '../../core/band/grade-band.service';
import { SpeechService } from '../../core/speech/speech.service';
import { Star } from '../stars/star';

/**
 * S9 summary: the points the server says this session earned, the items done, then Done or One more
 * (a stopped quest: Keep going; a mission check not passed: Try again, or the lesson again). Junior can hear it.
 */
@Component({
  selector: 'app-summary',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Star],
  template: `
    <section class="sum" aria-labelledby="sum-title">
      <span class="trophy" aria-hidden="true">{{ notPassed() ? '💪' : '🏆' }}</span>
      <h1 id="sum-title">{{ title() }}</h1>
      <div class="earned">
        @if (summary().proof) {
          <p class="pts">{{ safe() }}</p>
        } @else {
          <p class="pts"><app-star /> <strong>{{ total() }}</strong> {{ total() === 1 ? 'point' : 'points' }}</p>
        }
        @if (bonus(); as text) {
          <p>{{ text }}</p>
        }
      </div>
      <p class="done"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 12.5l3.5 3.5L17 9M12 2.5a9.5 9.5 0 1 0 0 19 9.5 9.5 0 0 0 0-19z" /></svg>
        <span>{{ answers() }}</span></p>
      @if (note(); as text) {
        <p class="note">{{ text }}</p>
      }
      @if (band.isJunior()) {
        <button type="button" class="tap" [disabled]="!speech.available()" (click)="readAloud()">🔊 Read aloud</button>
      }
      <div class="go">
        @if (failed()) {
          <button type="button" class="tap primary" (click)="again.emit()">Try again</button>
          @if (mission(); as code) {
            <a class="tap" [routerLink]="['/mission', code]" [queryParams]="{ again: true }">See the lesson again</a>
          }
        }
        @if (isStory() && summary().complete && nextPart(); as link) {
          <a class="tap primary" [routerLink]="link" replaceUrl>Read part {{ link[2] }}</a>
        }
        <button type="button" class="tap" [class.primary]="!failed() && !(isStory() && summary().complete && nextPart())" (click)="done.emit()">Done</button>
        @if (!isMission() && !isQuest() && !isStory() && !isProof()) {
          <button type="button" class="tap" (click)="again.emit()">One more</button>
        } @else if (isQuest() && !summary().complete) {
          <button type="button" class="tap" (click)="again.emit()">Keep going</button>
        }
      </div>
    </section>
  `,
  styles: `
    .sum { text-align: center; }
    .trophy { font-size: 4rem; line-height: 1.2; }
    h1 { margin: 0 0 0.75rem; font-size: 1.8rem; }
    p { margin: 0; }
    .earned { padding: 0.75rem 1rem; border: 2px solid var(--ss-star-edge); border-radius: var(--ss-radius-lg); background: var(--ss-sun-soft); }
    .pts, .pts strong { font-size: 1.8rem; font-weight: 800; }
    .pts app-star { margin-inline-end: 0.25rem; }
    .done { display: flex; align-items: center; justify-content: center; gap: 0.5rem; margin-block: 0.75rem; padding: 0.75rem 0.5rem;
      border: 2px solid var(--ss-line); border-radius: var(--ss-radius-md); background: #fff; font-size: 0.95rem; font-weight: 700; }
    .done svg { flex: none; inline-size: 1.5em; block-size: 1.5em; }
    .done path { fill: none; stroke: var(--ss-green); stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
    .note { margin-block-end: 0.75rem; }
    .go { display: grid; gap: 0.75rem; margin-block-start: 1rem; }
    .go a { display: grid; place-items: center; text-decoration: none; }
  `,
})
export class Summary {
  readonly summary = input.required<SessionSummary>();
  /** The mission of a quick check, to open its lesson again. */
  readonly mission = input<string>();
  /** The address of the next part of a reading story; null after the last one. */
  readonly nextPart = input<string[] | null>(null);
  readonly done = output<void>();
  readonly again = output<void>();
  protected readonly band = inject(GradeBandService);
  protected readonly speech = inject(SpeechService);

  /** One quest a day: a finished one offers no second, a stopped one goes on. */
  protected readonly isQuest = computed(() => this.summary().kind === 'EXAM');

  /** A week's Proof Round (docs#160): it earns no points, and says how many of the week's points count. */
  protected readonly isProof = computed(() => this.summary().kind === 'PROOF');
  protected readonly safe = computed(() => {
    const p = this.summary().proof;
    return !p ? '' : p.payablePoints >= p.points ? 'All your points are safe!' : `${p.payablePoints} of your ${p.points} points count.`;
  });

  /** A finished mission is played again from its chapter, not from its check. */
  protected readonly isMission = computed(() => this.summary().kind === 'MISSION');
  /** The questions of a reading story (docs#179); played again from the story. */
  protected readonly isStory = computed(() => this.summary().kind === 'PASSAGE');
  /** A mission check stopped early or with too few right (docs#156). An API without `passed` is never read as failed. */
  protected readonly failed = computed(() => this.isMission() && this.summary().passed === false);
  /** Every question answered, but too few right. */
  protected readonly notPassed = computed(() => this.failed() && !!this.summary().complete);
  protected readonly note = computed(() => {
    const { complete, rightNeeded } = this.summary();
    if (!this.failed()) return '';
    return complete ? `You need ${rightNeeded} right. Try again with new questions!`
      : 'Answer all the questions to finish your mission.';
  });
  protected readonly title = computed(() =>
    this.isProof() ? (this.summary().complete ? 'Proof Round done!' : 'The Proof Round is over')
      : this.notPassed() ? 'Nearly there!' : !this.summary().complete ? 'Well done!'
      : this.isMission() ? 'Mission done!' : this.summary().kind === 'BOOK' ? 'Chapter practice done!' : this.isStory() ? (this.nextPart() ? 'Part done!' : 'You finished the story!') : this.isQuest() ? 'Quest done!' : 'Daily Mix done!');
  protected readonly bonusName = computed(() =>
    this.isMission() ? 'mission bonus' : this.isQuest() ? 'bonus for keeping up your quests' : 'Daily Mix bonus');

  protected readonly bonus = computed(() => {
    const points = this.summary().bonusPoints;
    return points > 0 ? `including a ${points}-point ${this.bonusName()}` : '';
  });
  protected readonly answers = computed(() => {
    const { attempts, correct } = this.summary();
    return `${attempts} ${attempts === 1 ? 'question' : 'questions'} done · ${correct} right`;
  });

  /** Shown as the API reports it: answer points plus any bonus, nothing computed here. */
  protected readonly total = computed(() => this.summary().pointsAwarded + this.summary().bonusPoints);

  protected readAloud() {
    if (this.isProof()) {
      this.speech.speak(`${this.title()} ${this.safe()} ${this.answers().replace(' ·', ',')}.`);
      return;
    }
    const points = `${this.total()} ${this.total() === 1 ? 'point' : 'points'}`;
    this.speech.speak(`${this.title()} ${points}${this.bonus() ? ', ' + this.bonus() : ''}. ${this.answers().replace(' ·', ',')}.${this.note() ? ' ' + this.note() : ''}`);
  }
}
