import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { SkillCatalog, SkillSummary } from '../../core/api/family.service';
import { MasteryOverview } from '../../core/api/mastery.service';
import { Badge, STATE_BADGE, StateBadge } from './state-badge';

const SUBJECT_LABEL: Record<SkillSummary['subject'], string> = {
  MATHS: 'Maths',
  ENGLISH: 'English',
  SCIENCE: 'Science',
};

/** Shows a skill catalog grouped by subject. Display only: the API decides which skills a child may see. */
@Component({
  selector: 'app-skill-list',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [StateBadge],
  template: `
    <p class="grade">Grade {{ catalog().grade === 0 ? 'KG' : catalog().grade }} · {{ catalog().skills.length }} skills</p>
    @for (group of groups(); track group.subject) {
      <section>
        <h2>{{ group.label }} <span class="count">{{ group.skills.length }}</span></h2>
        <ul>
          @for (skill of group.skills; track skill.code) {
            <li>
              <span class="title">{{ skill.title }}</span>
              @if (badges().get(skill.code); as b) {
                <app-state-badge [badge]="b" />
              }
              <span class="badge">G{{ skill.grade }}{{ skill.gradeTo ? '–' + skill.gradeTo : '' }}</span>
            </li>
          }
        </ul>
      </section>
    } @empty {
      <p>No skills yet. Ask a grown-up to import the curriculum.</p>
    }
  `,
  styles: `
    .grade { color: var(--ss-slate); margin: 0 0 1rem; }
    h2 { font-size: 1.1rem; margin: 1.25rem 0 0.5rem; color: var(--ss-blue); }
    .count { color: var(--ss-slate); font-weight: 400; font-size: 0.9rem; }
    ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 0.5rem; }
    li { display: flex; justify-content: space-between; align-items: center; gap: 0.75rem;
      min-height: 44px; padding: 0.5rem 0.75rem; border-radius: 0.75rem; background: var(--ss-cream); }
    .title { flex: 1; }
    .badge { flex: none; font-size: 0.8rem; font-weight: 600; color: var(--ss-teal); }
  `,
})
export class SkillList {
  readonly catalog = input.required<SkillCatalog>();
  /** The child's own mastery (`GET /me/mastery`); absent for a parent's view. */
  readonly mastery = input<MasteryOverview | null>(null);

  protected readonly badges = computed(() => {
    const out = new Map<string, Badge>();
    for (const m of this.mastery()?.skills ?? []) {
      const b = STATE_BADGE[m.state];
      if (b) out.set(m.skillCode, b);
    }
    return out;
  });

  protected readonly groups = computed(() => {
    const bySubject = new Map<SkillSummary['subject'], SkillSummary[]>();
    for (const s of this.catalog().skills) {
      bySubject.set(s.subject, [...(bySubject.get(s.subject) ?? []), s]);
    }
    return [...bySubject.entries()].map(([subject, skills]) => ({ subject, label: SUBJECT_LABEL[subject], skills }));
  });
}
