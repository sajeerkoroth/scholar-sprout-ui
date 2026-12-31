import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { MyReward, RewardService } from '../../core/api/reward.service';
import { GradeBandService } from '../../core/band/grade-band.service';
import { SpeechService } from '../../core/speech/speech.service';
import { dayName, rewardLabel } from './reward-text';

/**
 * On the child's Home: the Proof Round while it waits (docs#160), then what last week's points became (docs#159). It says
 * the rules before Start, because a question's clock runs from the moment it opens. Shows nothing when there is neither,
 * or when it cannot be read.
 */
@Component({
  selector: 'app-reward-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink],
  template: `
    @if (title(); as t) {
      <section class="box" aria-labelledby="reward-title">
        <div class="head">
          <h2 id="reward-title">{{ t }}</h2>
          @if (band.isJunior()) {
            <button type="button" class="tap aloud" [disabled]="!speech.available()" (click)="speech.speak(t + '. ' + lines().join(' '))"
                    [attr.aria-label]="'Read ' + t + ' aloud'">🔊</button>
          }
        </div>
        @for (line of lines(); track line) {
          <p>{{ line }}</p>
        }
        @if (reward()?.proof; as p) {
          <a class="start" routerLink="/play/proof">{{ p.answered ? 'Keep going' : 'Start' }}</a>
        }
      </section>
    }
  `,
  styles: `
    :host { display: block; }
    :host:empty { display: none; }
    .box { padding: 1rem; border: 2px solid var(--ss-star-edge); border-radius: var(--ss-radius-lg); background: var(--ss-sun-soft);
      overflow-wrap: anywhere; }
    .head { display: flex; align-items: center; justify-content: space-between; gap: 0.5rem; margin-bottom: 0.5rem; }
    h2 { margin: 0; font-size: 1.25rem; color: var(--ss-blue); }
    p { margin: 0 0 0.25rem; }
    .start { margin-top: 0.75rem; }
    .aloud { flex: none; padding: 0; }
  `,
})
export class RewardCard implements OnInit {
  private readonly api = inject(RewardService);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly band = inject(GradeBandService);
  protected readonly speech = inject(SpeechService);
  protected readonly reward = signal<MyReward | null>(null);

  protected readonly title = computed(() => {
    const r = this.reward();
    return r?.proof ? 'Prove your skills!' : r?.lastWeek ? "Last week's reward" : null;
  });

  protected readonly lines = computed(() => {
    const r = this.reward();
    if (r?.proof) {
      const left = r.proof.questions - r.proof.answered;
      return [`${left} questions${r.proof.answered ? ' left' : ''} about what you did last week. They keep your points safe.`,
        `There are no hints, and each question has ${r.proof.secondsPerQuestion} seconds.`,
        `Finish by ${dayName(r.proof.lastDay)}.`];
    }
    const w = r?.lastWeek;
    if (!w) return [];
    const points = w.payablePoints < w.points ? `${w.payablePoints} of your ${w.points} points count.` : `You earned ${w.points} points.`;
    if (w.status === 'CHECKING' || !w.reward) return [points, 'Your parent is checking it.'];
    const what = rewardLabel(w.reward);
    return [points, what ? (w.status === 'GIVEN' ? `You got: ${what}. 🎉` : `You will get: ${what}. 🎉`) : 'No gift last week. This week is a new chance!'];
  });

  ngOnInit() {
    this.api.mine().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({ next: (r) => this.reward.set(r), error: () => {} });
  }
}
