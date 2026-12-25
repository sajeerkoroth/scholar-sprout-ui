import { ChangeDetectionStrategy, Component, computed, inject, OnInit } from '@angular/core';
import { PointsService } from '../../core/api/points.service';
import { GradeBandService } from '../../core/band/grade-band.service';
import { Star } from '../stars/star';

/** Junior's star bar: each star stands for an equal share of the weekly target. */
export const STARS = 10;

/**
 * The points bar on top of every student screen (design doc S4): this week's points out of the weekly
 * target, both from `GET /me/points`. Junior sees a row of stars, Explorer a bar with numbers.
 * Points only until M5 (no money).
 */
@Component({
  selector: 'app-points-bar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Star],
  template: `
    @if (points(); as p) {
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
    .num { white-space: nowrap; }
  `,
})
export class PointsBar implements OnInit {
  private readonly service = inject(PointsService);
  protected readonly band = inject(GradeBandService);
  protected readonly points = this.service.points;

  /** Share of the weekly target, 0–100 (the server may let a week go past the target). */
  protected readonly percent = computed(() => {
    const p = this.points();
    return p && p.weeklyCap > 0 ? Math.min(100, (p.thisWeek / p.weeklyCap) * 100) : 0;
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
