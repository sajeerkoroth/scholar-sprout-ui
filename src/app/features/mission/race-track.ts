import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/** One robot on the track: how far it is (0–1), its fraction once it has run, and the flag put down for it. */
export interface Lane { at: number; label?: string; flag?: number }

/** How long a robot runs, as in the CSS below. */
export const RUN_MS = 1600;

/** No waiting for a child whose device asks for less motion: nothing moves then. */
export const moveMs = (ms: number) => (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 0 : ms);

/** A running track with a robot in each lane (docs#157). Everything sits at 22px + at × (width − 44px), the middle of a 44px slider thumb. */
@Component({
  selector: 'app-race-track',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <p class="ends" aria-hidden="true"><span>Start</span>@if (half()) {<span>Half</span>}<span>Finish</span></p>
    @for (l of lanes(); track $index) {
      <div class="lane" role="img" [attr.aria-label]="name($index) + (l.label ? ' ran ' + l.label + ' of the track' : ' is at the start')">
        @if (half()) { <span class="at half" style="--at: 0.5"></span> }
        @if (l.flag !== undefined) {
          <span class="at" [style.--at]="l.flag">
            <svg class="flag" viewBox="0 0 30 62"><path d="M3 60V4" class="pole" /><path d="M4 5h24l-7 8 7 9H4z" class="ink" [attr.fill]="colour($index)" /></svg>
          </span>
        }
        <span class="at robot" [class.home]="!l.at" [style.--at]="l.at">
          <svg viewBox="0 0 46 58" [attr.fill]="colour($index)">
            <path d="M23 9V3M12 37l-7 5M34 37l7-5" class="pole" /><circle cx="23" cy="4" r="3" class="ink" />
            <rect x="7" y="9" width="32" height="23" rx="8" class="ink" /><rect x="12" y="14" width="22" height="12" rx="5" fill="#fff" />
            <rect x="12" y="33" width="22" height="13" rx="4" class="ink" />
            <g fill="#1b1f3b"><circle cx="19" cy="20" r="2.6" /><circle cx="28" cy="20" r="2.6" /><circle cx="16" cy="51" r="5" /><circle cx="30" cy="51" r="5" /></g>
          </svg>
          @if (l.label) { <b [class.left]="l.at > 0.7 || (l.at > 0.25 && l.at < 0.5)">{{ l.label }}</b> }
        </span>
      </div>
    }
  `,
  styles: `
    :host { display: block; overflow: hidden; border-radius: var(--ss-radius); background: #b9472f; }
    .ends { display: flex; justify-content: space-between; margin: 0; padding: 0 8px; color: #fff; font-size: 0.95rem; font-weight: 700; }
    .lane { position: relative; block-size: 72px; border-block-start: 3px solid #fff; }
    .at { position: absolute; inset-block: 0; inset-inline-start: calc(22px + var(--at) * (100% - 44px)); inline-size: 0; }
    .half { margin-inline-start: -2px; border-inline-start: 4px dashed #fff; }
    .robot { transition: inset-inline-start 1.6s cubic-bezier(0.3, 0.1, 0.3, 1); }
    .robot.home { transition: none; }
    svg { position: absolute; inset-block-end: 4px; inset-inline-start: -23px; inline-size: 46px; block-size: 58px; }
    .flag { inset-inline-start: -3px; inline-size: 30px; block-size: 62px; }
    .ink { stroke: var(--ss-ink); stroke-width: 2.5; }
    .pole { fill: none; stroke: var(--ss-ink); stroke-width: 3.5; stroke-linecap: round; }
    b { position: absolute; inset-block-start: 20px; inset-inline-start: 27px; padding: 0 5px; border-radius: 8px; background: #fff; font-size: 1.1rem; }
    b.left { inset-inline: auto 27px; }
    @media (prefers-reduced-motion: reduce) { .robot { transition: none; } }
  `,
})
export class RaceTrack {
  readonly lanes = input.required<Lane[]>();
  readonly half = input(true);

  protected name(i: number) { return i ? 'Yellow' : 'Blue'; }
  protected colour(i: number) { return i ? '#ffcf52' : '#8fa5ff'; }
}
