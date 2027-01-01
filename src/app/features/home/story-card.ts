import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { PassageOverview } from '../../core/api/passage.service';
import { STORIES_ICON } from '../../core/subjects';

/** The story the API says is next; undefined when all are done. */
export const nextStoryOf = (o: PassageOverview) => o.passages.find((p) => p.code === o.next);

/** The reading stories on Home (docs#179): the next one. The whole card is one link, to the page with all of them. */
@Component({
  selector: 'app-story-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink],
  template: `
    <a routerLink="/stories">
      <svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path [attr.d]="icon" /></svg>
      <span class="text">
        <strong class="name">Stories</strong>
        <span>{{ next()?.title ? 'Next: ' + next()?.title : 'All done. Read one again.' }}</span>
      </span>
      <svg class="go" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7" /></svg>
    </a>
  `,
  styleUrl: './subject-card.scss',
})
export class StoryCard {
  readonly stories = input.required<PassageOverview>();
  protected readonly next = computed(() => nextStoryOf(this.stories()));
  protected readonly icon = STORIES_ICON;
}
