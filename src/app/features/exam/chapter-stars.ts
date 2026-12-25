import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { Star } from '../stars/star';

const STARS = 5;

/** A chapter's progress as the child sees it (docs#66): five stars, rounded down, so all five mean 100. */
@Component({
  selector: 'app-chapter-stars',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Star],
  template: `<span class="stars" role="img" [attr.aria-label]="count() + ' of ${STARS} stars'">
    @for (s of stars(); track $index) {<app-star [on]="s" />}
    <span class="num">{{ count() }}/${STARS}</span>
  </span>`,
  styles: `
    .stars { display: inline-flex; align-items: center; gap: 0.15rem; font-size: 1.3rem; line-height: 1; white-space: nowrap; }
    .num { margin-inline-start: 0.25rem; font-size: 1rem; font-weight: 700; }
  `,
})
export class ChapterStars {
  /** 0–100, as the API reports it. */
  readonly progress = input.required<number>();
  protected readonly count = computed(() => Math.floor((this.progress() * STARS) / 100));
  protected readonly stars = computed(() => Array.from({ length: STARS }, (_, i) => i < this.count()));
}
