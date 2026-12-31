import { Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { SignInAgainService } from './core/auth/sign-in-again.service';
import { MenuService } from './core/menu/menu.service';
import { Menu } from './features/menu/menu';

/** The shell: the menu (docs#142), on the pages that have one, and the page. */
@Component({
  selector: 'app-root',
  imports: [RouterOutlet, Menu],
  template: `
    @if (menu.current()) {
      <app-menu />
    }
    <div class="page"><router-outlet /></div>
  `,
  styles: `
    :host { display: block; }
    /* The menu takes part of the screen, so a page under it is not a full screen high. */
    :host(.menu) { --ss-page-height: 0; }
    @media (min-width: 1024px) {
      :host(.side) { display: flex; }
      :host(.side) .page { flex: 1; min-inline-size: 0; }
    }
  `,
  host: { '[class.menu]': '!!menu.current()', '[class.side]': '!!menu.current() && !menu.large()' },
})
export class App {
  protected readonly menu = inject(MenuService);

  constructor() {
    inject(SignInAgainService); // brings a parent back to the page that asked for the password
  }
}
