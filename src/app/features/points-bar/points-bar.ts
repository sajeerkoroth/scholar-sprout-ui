import { ChangeDetectionStrategy, Component, booleanAttribute, computed, inject, input, OnInit } from '@angular/core';
import { PointsService } from '../../core/api/points.service';
import { GradeBandService } from '../../core/band/grade-band.service';
import { money } from '../reward/reward-text';
import { Star } from '../stars/star';

/** Junior's star bar: each star stands for an equal share of the weekly target. */
export const STARS = 10;

/**
 * The points bar on top of every student screen (design doc S4): this week's points out of the weekly
 * target, both from `GET /me/points`. Junior sees a row of stars, Explorer a bar with numbers.
 * `compact` (question screens, docs#146) is one star and this week's number.
 * With a reward set (docs#159) a line under it says what the points are worth so far, as the server works it out.
 */
@Component({
  selector: 'app-points-bar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Star],
  template: `
    @if (points(); as p) {
      @if (compact()) {
        <span class="pill" role="img" [attr.aria-label]="p.thisWeek + ' points this week'"><app-star /> {{ p.thisWeek }}</span>
      } @else {
        <div class="week" role="progressbar" [attr.aria-valuenow]="p.thisWeek" aria-valuemin="0"
             [attr.aria-valuemax]="p.weeklyCap"
             [attr.aria-label]="p.thisWeek + ' of ' + p.weeklyCap + ' points this week'">
          @if (band.isJunior()) {
            <span class="stars" aria-hidden="true">
              @for (s of stars(); track $index) {
                <app-star [on]="s" />
              }
            </span>
            <span class="num" aria-hidden="true">{{ p.thisWeek }}</span>
          } @else {
            <span class="label" aria-hidden="true">This week</span>
            <span class="track" aria-hidden="true"><span class="fill" [style.inline-size.%]="percent()"></span></span>
            <span class="num" aria-hidden="true">{{ p.thisWeek }} / {{ p.weeklyCap }}</span>
          }
        </div>
        @if (worth(); as w) {
          <p class="worth">🎁 {{ w }}</p>
        }
      }
    }
  `,
  styles: `
    :host { display: block; }
    .week { display: flex; align-items: center; gap: 0.5rem; font-weight: 700; min-block-size: 44px; }
    .stars { display: flex; min-inline-size: 0; gap: 0.1rem; font-size: 1.4rem; line-height: 1; }
    .stars app-star { flex: 0 1 1em; min-inline-size: 0; block-size: auto; } /* ten stay on one line: they shrink to fit */
    .label { font-size: 0.9rem; color: var(--ss-slate); }
    .track { flex: 1; block-size: 1rem; box-sizing: border-box; border: 2px solid var(--ss-star-edge);
      border-radius: var(--ss-radius-full); background: #fff; overflow: hidden; }
    .fill { display: block; block-size: 100%; background: var(--ss-sun); }
    .pill { display: inline-block; padding: 0.15rem 0.75rem; border: 2px solid var(--ss-star-edge);
      border-radius: var(--ss-radius-full); background: var(--ss-sun); font-weight: 700; white-space: nowrap; }
    .pill app-star { margin-inline-end: 0.15rem; }
    .num { white-space: nowrap; }
    .worth { margin: 0; font-weight: 700; overflow-wrap: anywhere; }
  `,
})
export class PointsBar implements OnInit {
  private readonly service = inject(PointsService);
  protected readonly band = inject(GradeBandService);
  readonly compact = input(false, { transform: booleanAttribute });
  protected readonly points = this.service.points;

  /** Share of the weekly target, 0–100 (the server may let a week go past the target). */
  protected readonly percent = computed(() => {
    const p = this.points();
    return p && p.weeklyCap > 0 ? Math.min(100, (p.thisWeek / p.weeklyCap) * 100) : 0;
  });
  protected readonly worth = computed(() => {
    const r = this.points()?.reward;
    if (r?.kind === 'MONEY') return `${money(r.amount ?? 0, r.currency ?? '')} so far`;
    return r?.kind === 'GIFT' ? (r.giftEarned ? `${r.giftName}: you reached it!` : `${r.giftName} at ${r.giftPoints} points`) : null;
  });
  /** One flag per star: lit once the week has reached that star's share of the target. */
  protected readonly stars = computed(() => {
    const p = this.points();
    const filled = p && p.weeklyCap > 0 ? Math.min(STARS, Math.floor((p.thisWeek * STARS) / p.weeklyCap)) : 0;
    return Array.from({ length: STARS }, (_, i) => i < filled);
  });

  ngOnInit() {
    this.service.refresh();
  }
}
