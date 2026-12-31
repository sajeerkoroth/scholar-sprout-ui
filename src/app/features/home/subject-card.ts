import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { BookProgress } from '../../core/api/book.service';
import { ChapterStars } from '../exam/chapter-stars';
import { SUBJECT_ICON, SUBJECT_LABEL, subjectPath } from '../../core/subjects';

/** The chapter the class is on, as the book lists it; undefined when none is set. */
export const currentChapterOf = (b: BookProgress) => b.chapters.find((c) => c.code === b.currentChapter?.code);

/**
 * A child's school book on Home (docs#144): its name, the chapter the class is on and its stars. The whole card is one
 * link, to that chapter's page (missions and Practise are there) or to the book when no chapter is set.
 */
@Component({
  selector: 'app-subject-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, ChapterStars],
  template: `
    <a [routerLink]="chapter() ? ['/chapter', chapter()!.code] : ['/my-book', path()]">
      <svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path [attr.d]="icon[book().subject]" /></svg>
      <span class="text">
        <span class="name"><strong>{{ subjectLabel[book().subject] }}</strong> ({{ book().book }})</span>
        @if (chapter(); as c) {
          <span>{{ c.number }}. {{ c.title }}</span>
          @if (c.progress !== undefined) {
            <app-chapter-stars [progress]="c.progress" />
          } @else {
            <span class="muted">Use your book</span>
          }
        } @else {
          <span>Which chapter is your class on?</span>
        }
      </span>
      <svg class="go" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7" /></svg>
    </a>
  `,
  styles: `
    :host { display: block; }
    a { display: flex; flex-wrap: wrap; align-items: center; gap: 0.75rem; box-sizing: border-box; min-height: var(--ss-tap); padding: 0.75rem;
      border: 2px solid var(--ss-line-strong); border-radius: var(--ss-radius-md); background: #fff; color: var(--ss-ink);
      text-decoration: none; }
    .text { flex: 1 1 8rem; min-width: 0; display: grid; gap: 0.25rem; overflow-wrap: anywhere; }
    .name { font-size: 1.1rem; }
    .muted { color: var(--ss-slate); }
    svg { flex: none; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
    .icon { inline-size: 1.75rem; block-size: 1.75rem; padding: 0.5rem; border-radius: var(--ss-radius); background: var(--ss-blue); color: #fff; }
    .go { inline-size: 1.5rem; block-size: 1.5rem; color: var(--ss-slate); }
  `,
})
export class SubjectCard {
  readonly book = input.required<BookProgress>();
  protected readonly chapter = computed(() => currentChapterOf(this.book()));
  protected readonly path = computed(() => subjectPath(this.book().subject));
  protected readonly icon = SUBJECT_ICON;
  protected readonly subjectLabel = SUBJECT_LABEL;
}
