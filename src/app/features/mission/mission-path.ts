import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MissionSummary } from '../../core/api/mission.service';

/** The missions of one chapter in order (docs#107); done ones can be played again, none is locked. */
@Component({
  selector: 'app-mission-path',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink],
  template: `
    <h2>Your missions</h2>
    <ol>
      @for (m of missions(); track m.code) {
        <li>
          <a [routerLink]="['/mission', m.code]" [class.done]="m.done" [class.next]="m.code === next()">
            <span class="spot" aria-hidden="true">{{ m.done ? '✓' : m.number }}</span>
            <span class="text">
              <span class="title">{{ m.title }}</span>
              <span class="more">{{ m.done ? 'Done. Play again' : (m.code === next() ? 'Play next · ' : '') + 'about ' + m.minutes + ' min' }}</span>
            </span>
          </a>
        </li>
      }
    </ol>
  `,
  styles: `
    h2 { font-size: 1.2rem; margin: 1rem 0 0.5rem; color: var(--ss-blue); }
    ol { list-style: none; margin: 0 0 1.25rem; padding: 0; display: grid; gap: 0.75rem; }
    li { position: relative; }
    li + li::before { content: ''; position: absolute; inset-inline-start: 2rem; inset-block-start: -0.75rem;
      block-size: 0.75rem; inline-size: 4px; background: #dfe3f0; }
    a { display: flex; align-items: center; gap: 0.75rem; box-sizing: border-box; min-block-size: var(--ss-tap);
      padding: 0.5rem 0.75rem; border: 3px solid transparent; border-radius: 1rem; background: var(--ss-cream);
      color: var(--ss-ink); text-decoration: none; }
    a.next { border-color: var(--ss-blue); background: #e8eefc; }
    a:focus-visible { outline: 3px solid var(--ss-sun); outline-offset: 2px; }
    .spot { flex: none; display: grid; place-items: center; inline-size: 2.25rem; block-size: 2.25rem; border-radius: 50%;
      background: var(--ss-blue); color: #fff; font-weight: 700; }
    .done .spot { background: var(--ss-green); }
    .title { display: block; font-weight: 700; }
    .more { font-size: 0.9rem; color: var(--ss-slate); }
  `,
})
export class MissionPath {
  readonly missions = input.required<MissionSummary[]>();
  protected readonly next = computed(() => this.missions().find((m) => !m.done)?.code);
}
