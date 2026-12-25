import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { MasteryState } from '../../core/api/mastery.service';

export interface Badge {
  label: string;
  css: string;
}

/** The two states a child is shown (docs#38); Relearning is a Rusty skill that failed again, so it shows Rusty. */
export const STATE_BADGE: Partial<Record<MasteryState, Badge>> = {
  DUE: { label: 'Due', css: 'due' },
  RUSTY: { label: 'Rusty', css: 'rusty' },
  RELEARNING: { label: 'Rusty', css: 'rusty' },
};

/** The Due or Rusty pill on a skill. */
@Component({
  selector: 'app-state-badge',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<span [class]="'state ' + badge().css">{{ badge().label }}</span>`,
  styles: `
    :host { flex: none; }
    .state { display: block; font-size: 0.85rem; font-weight: 700; padding: 0.2rem 0.6rem; border-radius: 999px; }
    .state.due { background: var(--ss-sun-soft); color: #7a4b00; }
    .state.rusty { background: var(--ss-coral-soft); color: #9a3412; }
  `,
})
export class StateBadge {
  readonly badge = input.required<Badge>();
}
