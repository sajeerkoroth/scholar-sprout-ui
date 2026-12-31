import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LessonOverview, SubjectLessons } from '../../core/api/mission.service';
import { SUBJECT_ICON, SUBJECT_LABEL, subjectPath } from '../../core/subjects';

/** The lesson the API says is next; undefined when all are done. */
export const nextLessonOf = (o: LessonOverview) => o.topics.flatMap((t) => t.lessons).find((l) => l.code === o.next);

/** A subject's topic lessons on Home (docs#181): the next one. The whole card is one link, to the page with all of them. */
@Component({
  selector: 'app-lesson-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink],
  template: `
    <a [routerLink]="['/lessons', path()]">
      <svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path [attr.d]="icon()" /></svg>
      <span class="text">
        <strong class="name">{{ label() }} lessons</strong>
        @if (next(); as l) {
          <span>Next: {{ l.title }}</span>
          <span class="muted">about {{ l.minutes }} min{{ l.points ? ' · ' + l.points + ' points' : '' }}</span>
        } @else {
          <span>All done. Play one again.</span>
        }
      </span>
      <svg class="go" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7" /></svg>
    </a>
  `,
  styleUrl: './subject-card.scss',
})
export class LessonCard {
  readonly lessons = input.required<SubjectLessons>();
  protected readonly next = computed(() => nextLessonOf(this.lessons()));
  protected readonly path = computed(() => subjectPath(this.lessons().subject));
  protected readonly label = computed(() => SUBJECT_LABEL[this.lessons().subject]);
  protected readonly icon = computed(() => SUBJECT_ICON[this.lessons().subject]);
}
