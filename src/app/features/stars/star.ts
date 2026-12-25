import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/**
 * One star, as tall as the text around it (docs#140): earned is filled with a dark edge, empty is only an outline.
 * Decoration: the text or label beside it says the number.
 */
@Component({
  selector: 'app-star',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
    <path d="M12 2.2l3 6.2 6.8.9-5 4.7 1.3 6.8L12 17.5l-6.1 3.3L7.2 14l-5-4.7 6.8-.9z" />
  </svg>`,
  styles: `
    :host { display: inline-block; flex: none; inline-size: 1em; block-size: 1em; line-height: 1; vertical-align: -0.125em; }
    svg { display: block; inline-size: 100%; block-size: 100%; }
    path { fill: none; stroke: var(--ss-slate); stroke-width: 1.8; stroke-linejoin: round; }
    :host(.on) path { fill: var(--ss-sun); stroke: var(--ss-star-edge); }
  `,
  host: { '[class.on]': 'on()' },
})
export class Star {
  readonly on = input(true);
}
