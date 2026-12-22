import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

const STARS = 5;

/** A chapter's progress as the child sees it (docs#66): five stars, rounded down, so all five mean 100. */
@Component({
  selector: 'app-chapter-stars',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<span class="stars" role="img" [attr.aria-label]="count() + ' of ${STARS} stars'">{{ text() }}</span>`,
  styles: `.stars { color: #a65f00; font-size: 1.3rem; letter-spacing: 0.1em; white-space: nowrap; }`,
})
export class ChapterStars {
  /** 0–100, as the API reports it. */
  readonly progress = input.required<number>();
  protected readonly count = computed(() => Math.floor((this.progress() * STARS) / 100));
  protected readonly text = computed(() => '★'.repeat(this.count()) + '☆'.repeat(STARS - this.count()));
}
