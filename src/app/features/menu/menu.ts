import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink } from '@angular/router';
import { filter, map } from 'rxjs';
import { MenuKey, MenuService } from '../../core/menu/menu.service';
import { STORIES_ICON, SUBJECT_ICON } from '../../core/subjects';

/** Line icons on a 24 by 24 grid, drawn here so nothing is loaded. */
const ICON: Record<Exclude<MenuKey, 'subject'> | 'logout', string> = {
  home: 'M4 11 12 4l8 7v9h-5v-6H9v6H4z',
  ...SUBJECT_ICON,
  stories: STORIES_ICON,
  topics: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z',
  book: 'M12 6C9 4 6 4 3 5v14c3-1 6-1 9 1 3-2 6-2 9-1V5c-3-1-6-1-9 1zM12 6v14',
  exam: 'M4 5h16v16H4zM4 10h16M8 3v4M16 3v4M9 15l2 2 4-4',
  rewards: 'M4 9h16v4H4zM6 13v7h12v-7M12 9v11M12 9C8 9 7 4 10 4c2 0 2 5 2 5s0-5 2-5c3 0 2 5-2 5z',
  logout: 'M10 4H4v16h6M9 12h11M16 8l4 4-4 4',
};

/**
 * The menu (docs#142): along the top on a phone or small tablet, on the left from 1024px. Junior keeps a large top
 * menu at every width. The current page has a soft background, a bolder label and a bar, never colour alone.
 */
@Component({
  selector: 'app-menu',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink],
  template: `
    <nav aria-label="Main menu" [class.large]="menu.large()">
      @if (menu.ready()) {
        <p class="name" aria-hidden="true">ScholarSprout</p>
        <ul>
          @for (item of menu.items(); track item.key) {
            <li>
              <a [routerLink]="item.link" [class.on]="menu.current() === item.key"
                 [attr.aria-current]="menu.current() !== item.key ? null : url() === item.link ? 'page' : 'true'">
                <svg viewBox="0 0 24 24" aria-hidden="true"><path [attr.d]="icon[item.key]" /></svg>
                <span>{{ item.label }}</span>
              </a>
            </li>
          }
          <li class="last">
            <button type="button" (click)="menu.logout()">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path [attr.d]="icon.logout" /></svg>
              <span>Log out</span>
            </button>
          </li>
        </ul>
      }
    </nav>
  `,
  styles: `
    :host { display: block; }
    nav { box-sizing: border-box; min-block-size: 4rem; background: var(--ss-bg); border-block-end: 2px solid var(--ss-line);
      padding: calc(env(safe-area-inset-top) + 0.25rem) calc(env(safe-area-inset-right) + 0.25rem) 0.25rem
        calc(env(safe-area-inset-left) + 0.25rem); }
    .name { display: none; margin: 0 0 1rem; padding-inline: 0.5rem; color: var(--ss-blue); font-size: 1.25rem; font-weight: 800; }
    ul { display: flex; flex-wrap: wrap; gap: 0.25rem; max-inline-size: 40rem; margin: 0 auto; padding: 0; list-style: none; }
    li { flex: 1 1 0; min-inline-size: min-content; display: flex; }
    a, button { flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 0.125rem;
      box-sizing: border-box; min-inline-size: 48px; min-block-size: 56px; padding: 0.25rem; border: 0;
      border-block-end: 4px solid transparent; border-radius: var(--ss-radius); background: none; color: var(--ss-ink);
      font: inherit; font-size: 0.875rem; font-weight: 600; line-height: 1.2; text-align: center; text-decoration: none;
      cursor: pointer; touch-action: manipulation; }
    button { color: var(--ss-slate); }
    svg { flex: none; inline-size: 1.5rem; block-size: 1.5rem; fill: none; stroke: currentColor; stroke-width: 2;
      stroke-linecap: round; stroke-linejoin: round; }
    .on { border-color: var(--ss-blue); background: var(--ss-blue-soft); color: var(--ss-blue); font-weight: 800; }

    .large :is(a, button) { flex-flow: row wrap; gap: 0 0.375rem; min-block-size: 64px; min-inline-size: 64px;
      font-size: 0.9rem; border: 2px solid var(--ss-line-strong); border-block-end-width: 4px; background: #fff; }
    .large .on { border-color: var(--ss-blue); background: var(--ss-blue-soft); }

    @media (min-width: 1024px) {
      nav:not(.large) { position: sticky; inset-block-start: 0; display: flex; flex-direction: column; inline-size: min(12.5rem, 28vw);
        block-size: 100dvh; overflow-y: auto; border-block-end: 0; border-inline-end: 2px solid var(--ss-line);
        padding: calc(env(safe-area-inset-top) + 1.5rem) 1rem calc(env(safe-area-inset-bottom) + 1.5rem)
          calc(env(safe-area-inset-left) + 1rem); }
      nav:not(.large) .name { display: block; }
      nav:not(.large) ul { flex: 1; flex-flow: column nowrap; inline-size: 100%; }
      nav:not(.large) li { flex: none; }
      nav:not(.large) .last { margin-block-start: auto; }
      nav:not(.large) :is(a, button) { flex-direction: row; justify-content: start; gap: 0.625rem; min-block-size: 48px;
        padding: 0.5rem 0.75rem; border-block-end: 0; border-inline-start: 4px solid transparent; font-size: 1rem;
        text-align: start; }
      nav:not(.large) .on { border-color: var(--ss-blue); }
    }
  `,
})
export class Menu {
  protected readonly menu = inject(MenuService);
  private readonly router = inject(Router);
  protected readonly icon = ICON;
  protected readonly url = toSignal(this.router.events.pipe(filter((e) => e instanceof NavigationEnd), map(() => this.router.url)),
    { initialValue: this.router.url });
}
