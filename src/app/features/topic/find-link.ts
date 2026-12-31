import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ExamSubjectName } from '../../core/api/exam.service';
import { SUBJECT_LABEL, subjectPath } from '../../core/subjects';

/** The way to the topic search (docs#190), drawn as a search box. On Home it names no subject and opens Maths, the first. */
@Component({
  selector: 'app-find-link',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink],
  template: `
    <a [routerLink]="['/find', path()]">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13zM15.5 15.5 20 20" /></svg>
      <span>{{ label() }}</span>
    </a>
  `,
  styles: `
    :host { display: block; }
    a { display: flex; align-items: center; gap: 0.75rem; box-sizing: border-box; min-height: var(--ss-tap); padding: 0.5rem 1rem;
      border: 2px solid var(--ss-line-strong); border-radius: 999px; background: #fff; color: var(--ss-slate); font-weight: 600;
      text-decoration: none; }
    svg { flex: none; inline-size: 1.5rem; block-size: 1.5rem; fill: none; stroke: var(--ss-blue); stroke-width: 2.5; stroke-linecap: round; }
    span { min-inline-size: 0; overflow-wrap: anywhere; }
  `,
})
export class FindLink {
  readonly subject = input<ExamSubjectName>();
  protected readonly path = computed(() => subjectPath(this.subject() ?? 'MATHS'));
  protected readonly label = computed(() => {
    const s = this.subject();
    return s ? `Find a topic in ${SUBJECT_LABEL[s]}` : 'What do you want to learn?';
  });
}
