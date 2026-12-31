import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { MissionPicture } from '../../core/api/mission.service';
import { MissionPics } from './mission-pics';

/**
 * Pictures on one spot, of which one shows; changing `index` fades to another (docs#182: a picture keeps still, the app
 * moves between pictures). All load at once, so a change never waits for the network and nothing below moves.
 */
@Component({
  selector: 'app-mission-frames',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MissionPics],
  template: `
    @for (p of pics(); track $index) {
      <app-mission-pics [pics]="[p]" [class.on]="$index === index()" [attr.aria-hidden]="$index === index() ? null : true" />
    }
    @if (index() < 0) {
      <p>{{ hint() }}</p>
    }
  `,
  styles: `
    :host { display: grid; align-items: center; }
    app-mission-pics, p { grid-area: 1 / 1; min-inline-size: 0; }
    app-mission-pics { opacity: 0; visibility: hidden; transition: opacity 0.7s, visibility 0.7s; }
    .on { opacity: 1; visibility: visible; }
    p { margin: 0; padding: 1rem; text-align: center; font-size: 1.1rem; color: var(--ss-slate); }
    @media (prefers-reduced-motion: reduce) { app-mission-pics { transition: none; } }
  `,
})
export class MissionFrames {
  readonly pics = input.required<MissionPicture[]>();
  /** Which one shows; -1 for none yet, with the hint in its place. */
  readonly index = input(0);
  readonly hint = input('Tap a picture.');
}
