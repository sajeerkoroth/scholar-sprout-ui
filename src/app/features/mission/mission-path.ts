import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MissionSummary } from '../../core/api/mission.service';

/** The missions of one chapter, or the lessons of one topic, in order (docs#107, #181); done ones can be played again, none is locked. */
@Component({
  selector: 'app-mission-path',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink],
  template: `
    <h2>{{ heading() }}</h2>
    <ol>
      @for (m of missions(); track m.code) {
        <li>
          <a [routerLink]="['/mission', m.code]" [class.done]="m.done" [class.next]="m.code === next()">
            <span class="spot" aria-hidden="true">
              @if (m.done) {
                <svg viewBox="0 0 24 24"><path d="M5 13l5 5 9-11" /></svg>
              } @else if (m.code === next()) {
                <svg viewBox="0 0 24 24"><path d="M8 5l11 7-11 7z" /></svg>
              } @else {
                {{ m.number }}
              }
            </span>
            <span class="text">
              <span class="title">{{ m.number }}. {{ m.title }}</span>
              <span class="more">{{ m.done ? 'Done. Play again' : (m.code === next() ? 'Play next · ' : '') + 'about ' + m.minutes + ' min' + (m.points ? ' · ' + m.points + ' points' : '') }}</span>
            </span>
          </a>
        </li>
      }
    </ol>
  `,
  styles: `
    h2 { font-size: 1.2rem; margin: 0 0 0.5rem; color: var(--ss-blue); }
    /* One column on a phone, never more than two. */
    ol { list-style: none; margin: 0; padding: 0; display: grid; gap: 0.5rem;
      grid-template-columns: repeat(auto-fit, minmax(min(100%, max(15rem, 40%)), 1fr)); }
    li { display: grid; }
    a { display: flex; align-items: center; gap: 0.75rem; box-sizing: border-box; min-block-size: var(--ss-tap);
      padding: 0.75rem 1rem; border: 2px solid var(--ss-line-strong); border-radius: var(--ss-radius-md); background: #fff;
      color: var(--ss-ink); text-decoration: none; }
    a.done { border-color: var(--ss-green); background: var(--ss-green-soft); }
    a.next { border: 3px solid var(--ss-blue); background: var(--ss-blue-soft); }
    .spot { flex: none; display: grid; place-items: center; box-sizing: border-box; inline-size: 2.5rem; block-size: 2.5rem;
      border: 2px solid var(--ss-line-strong); border-radius: 50%; background: #fff; color: var(--ss-slate); font-weight: 700; }
    .done .spot { border-color: var(--ss-green); background: var(--ss-green); color: #fff; }
    .next .spot { border-color: var(--ss-blue); background: var(--ss-blue); color: #fff; }
    svg { inline-size: 1.4rem; block-size: 1.4rem; fill: none; stroke: currentColor; stroke-width: 2.5; stroke-linecap: round;
      stroke-linejoin: round; }
    .text { min-inline-size: 0; overflow-wrap: anywhere; }
    .title { display: block; font-weight: 700; line-height: 1.3; }
    .more { font-size: 0.9rem; font-weight: 600; color: var(--ss-slate); }
    .done .more { color: var(--ss-green); }
    .next .more { color: var(--ss-blue); }
  `,
})
export class MissionPath {
  readonly missions = input.required<MissionSummary[]>();
  readonly heading = input('Missions');
  /** The one to play next, when this is one of several paths and it may be on another; else the first not done. */
  readonly nextCode = input<string | null>();
  protected readonly next = computed(() => {
    const given = this.nextCode();
    return given === undefined ? this.missions().find((m) => !m.done)?.code : given;
  });
}
