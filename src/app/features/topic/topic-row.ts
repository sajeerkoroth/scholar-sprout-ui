import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TopicSummary } from '../../core/api/topic.service';
import { GradeBandService } from '../../core/band/grade-band.service';
import { SpeechService } from '../../core/speech/speech.service';
import { STATE_BADGE, StateBadge } from '../skills/state-badge';

/** One topic in a list (docs#190): opens its page, or says "Coming soon" when the app has nothing for it yet. */
@Component({
  selector: 'app-topic-row',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, StateBadge],
  template: `
    @if (topic().ready) {
      <a class="row" [routerLink]="['/topic', topic().skillCode]" [queryParams]="{ q: q() || null }">
        <span class="title">{{ topic().title }}</span>
        @if (badge(); as b) {
          <app-state-badge [badge]="b" />
        } @else if (topic().state === 'MASTERED') {
          <span class="note good">🏅 Mastered</span>
        } @else if (topic().state === 'LEARNING') {
          <span class="note">Started</span>
        }
      </a>
    } @else {
      <p class="row soon"><span class="title">{{ topic().title }}</span> <span class="note">Coming soon</span></p>
    }
    @if (band.isJunior()) {
      <button type="button" class="tap ghost" [disabled]="!speech.available()" (click)="speech.speak(topic().title)"
              [attr.aria-label]="'Read ' + topic().title + ' aloud'">🔊</button>
    }
  `,
  styles: `
    :host { display: flex; align-items: stretch; gap: 0.5rem; }
    .row { flex: 1; min-inline-size: 0; display: flex; flex-wrap: wrap; align-items: center; gap: 0.25rem 0.75rem; box-sizing: border-box;
      min-block-size: var(--ss-tap); margin: 0; padding: 0.5rem 1rem; border: 2px solid var(--ss-line-strong);
      border-radius: var(--ss-radius-md); background: #fff; color: var(--ss-ink); text-decoration: none; }
    .title { flex: 1 1 10rem; min-inline-size: 0; font-weight: 700; line-height: 1.3; overflow-wrap: anywhere; }
    .soon { border-style: dashed; background: none; }
    .soon .title { font-weight: 600; color: var(--ss-slate); }
    .note { font-size: 0.9rem; font-weight: 600; color: var(--ss-slate); }
    .good { color: var(--ss-green); }
    .tap { flex: none; }
  `,
})
export class TopicRow {
  protected readonly band = inject(GradeBandService);
  protected readonly speech = inject(SpeechService);
  readonly topic = input.required<TopicSummary>();
  /** What was searched, so that the topic's page can lead back to the same answers. */
  readonly q = input<string>();
  protected readonly badge = computed(() => STATE_BADGE[this.topic().state]);
}
