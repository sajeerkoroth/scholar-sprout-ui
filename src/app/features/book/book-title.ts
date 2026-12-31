import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { BookProgress } from '../../core/api/book.service';
import { SUBJECT_ICON, SUBJECT_LABEL } from '../../core/subjects';

/** The child's book as a heading: the icon of its subject, then "Maths (Maths Mela)". */
@Component({
  selector: 'app-book-title',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<svg viewBox="0 0 24 24" aria-hidden="true"><path [attr.d]="icon[book().subject]" /></svg>
    <span class="text"><strong>{{ subjectLabel[book().subject] }}</strong>&ngsp;<span class="name">({{ book().book }})</span></span>`,
  styles: `
    :host { display: flex; align-items: center; gap: 0.6rem; font-size: 1.5rem; line-height: 1.3; }
    svg { flex: none; inline-size: 1.5rem; block-size: 1.5rem; padding: 0.5rem; border-radius: var(--ss-radius);
      background: var(--ss-blue); color: #fff; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round;
      stroke-linejoin: round; }
    .text { min-inline-size: 0; overflow-wrap: anywhere; }
    strong { font-weight: 800; }
    .name { font-size: 1.1rem; font-weight: 700; color: var(--ss-slate); }
  `,
})
export class BookTitle {
  readonly book = input.required<Pick<BookProgress, 'subject' | 'book'>>();
  protected readonly icon = SUBJECT_ICON;
  protected readonly subjectLabel = SUBJECT_LABEL;
}
