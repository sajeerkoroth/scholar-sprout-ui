import { ChangeDetectionStrategy, Component, computed, inject, input, OnDestroy, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { SkillCatalog } from '../../core/api/family.service';
import { MasteryOverview, PowerUp } from '../../core/api/mastery.service';
import { GradeBandService } from '../../core/band/grade-band.service';
import { SpeechService } from '../../core/speech/speech.service';
import { SUBJECT_LABEL } from '../../core/subjects';
import { Badge, STATE_BADGE, StateBadge } from '../skills/state-badge';

/** Rows shown before "Show all": about one phone screen for Junior. The button names the full count. */
const FIRST_ROWS = 5;

interface ReviewRow {
  code: string;
  title: string;
  subject: string;
  badge: Badge;
  nextReviewAt: number;
}

/**
 * "To review" on a child's Home (docs#54), each with its subject (docs#144): the skills the API marks Due, Rusty or Relearning, earliest
 * `nextReviewAt` first, then the open Power-up. Display only: states and dates come from the API. Nothing is
 * rendered when there is nothing to review.
 */
@Component({
  selector: 'app-review-list',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, StateBadge],
  template: `
    @if (rows().length || powerUp()) {
      <section aria-labelledby="review-title">
        <h2 id="review-title">To review</h2>
        @if (rows().length) {
          <ul>
            @for (row of shown(); track row.code) {
              <li>
                <a [routerLink]="['/play/skill', row.code]">
                  <span class="text"><span class="title">{{ row.title }}</span><span class="subject">{{ row.subject }}</span></span>
                  <app-state-badge [badge]="row.badge" />
                </a>
                @if (band.isJunior()) {
                  <button type="button" class="tap ghost" [disabled]="!speech.available()"
                          (click)="speech.speak(row.title)" [attr.aria-label]="'Read ' + row.title + ' aloud'">🔊</button>
                }
              </li>
            }
          </ul>
          @if (rows().length > firstRows) {
            <button type="button" class="tap more" [attr.aria-expanded]="showAll()" (click)="showAll.set(!showAll())">
              {{ showAll() ? 'Show fewer' : 'Show all ' + rows().length }}
            </button>
          }
        }
        @if (powerUp(); as pu) {
          <div class="power" role="group" aria-labelledby="power-title">
            <h3 id="power-title">⚡ Power-up</h3>
            <p>{{ pu.message }}</p>
            <div class="meter" role="progressbar" aria-label="Power-up progress" [attr.aria-valuenow]="pu.progress"
                 aria-valuemin="0" aria-valuemax="100">
              <span [style.width.%]="pu.progress"></span>
            </div>
            <p class="note">It is part of your Daily Mix.</p>
          </div>
        }
      </section>
    }
  `,
  styles: `
    section { margin-bottom: 1rem; }
    h2 { font-size: 1.1rem; margin: 0 0 0.5rem; color: var(--ss-blue); }
    ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 0.5rem;
      grid-template-columns: repeat(auto-fit, minmax(min(18rem, 100%), 1fr)); }
    li { display: flex; align-items: center; gap: 0.25rem; }
    a { flex: 1; min-width: 0; display: flex; flex-wrap: wrap; align-items: center; gap: 0.25rem 0.75rem;
      min-height: var(--ss-tap); box-sizing: border-box; padding: 0.5rem 0.75rem; border: 2px solid var(--ss-line-strong);
      border-radius: var(--ss-radius);
      background: var(--ss-cream); color: var(--ss-ink); text-decoration: none; }
    .text { flex: 1 1 8rem; min-width: 0; display: grid; overflow-wrap: anywhere; }
    .title { font-weight: 600; }
    .subject { color: var(--ss-slate); font-size: 0.9rem; }
    .tap.ghost { flex: none; padding: 0; }
    .more { inline-size: 100%; margin-top: 0.5rem; }
    .power { margin-top: 0.75rem; padding: 1rem; border-radius: var(--ss-radius-md); background: var(--ss-teal-soft); }
    .power h3 { margin: 0 0 0.25rem; font-size: 1.25rem; color: var(--ss-teal); }
    .power p { margin: 0 0 0.75rem; }
    .power .note { margin: 0.5rem 0 0; color: var(--ss-slate); font-size: 0.9rem; }
    .meter { height: 0.75rem; border-radius: 999px; background: #fff; overflow: hidden; }
    .meter span { display: block; height: 100%; background: var(--ss-teal); border-radius: 999px; }
  `,
})
export class ReviewList implements OnDestroy {
  /** Gives the titles; a skill it does not list (above the child's grade or retired) cannot start, so gets no row. */
  readonly catalog = input.required<SkillCatalog>();
  readonly mastery = input<MasteryOverview | null>(null);
  /** The open Power-up, or null when there is none or it is paused (exam mode). */
  readonly powerUp = input<PowerUp | null>(null);

  protected readonly band = inject(GradeBandService);
  protected readonly speech = inject(SpeechService);
  protected readonly firstRows = FIRST_ROWS;
  protected readonly showAll = signal(false);

  protected readonly rows = computed(() => {
    const skills = new Map(this.catalog().skills.map((s) => [s.code, s]));
    const rows: ReviewRow[] = [];
    for (const m of this.mastery()?.skills ?? []) {
      const badge = STATE_BADGE[m.state];
      const skill = skills.get(m.skillCode);
      if (!badge || !skill || m.playable === false) continue; // one asked only in a story cannot start here (docs#179)
      // The contract makes the date optional: a row without one goes last. Equal dates keep the API's order.
      const nextReviewAt = m.nextReviewAt ? Date.parse(m.nextReviewAt) : Number.MAX_VALUE;
      rows.push({ code: m.skillCode, title: skill.title, subject: SUBJECT_LABEL[skill.subject], badge, nextReviewAt });
    }
    return rows.sort((a, b) => a.nextReviewAt - b.nextReviewAt);
  });
  protected readonly shown = computed(() => (this.showAll() ? this.rows() : this.rows().slice(0, FIRST_ROWS)));

  ngOnDestroy() {
    this.speech.stop();
  }
}
