import { ChangeDetectionStrategy, Component } from '@angular/core';

/** The label of the chapter the class is on. */
@Component({
  selector: 'app-class-here',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 21V4h12l-3 4 3 4H6" /></svg>Our class is here`,
  styles: `
    :host { display: inline-flex; align-items: center; gap: 0.35rem; box-sizing: border-box; max-inline-size: 100%;
      padding: 0.2rem 0.65rem; border-radius: 1rem; background: var(--ss-green); color: #fff; font-size: 0.9rem; font-weight: 700;
      line-height: 1.3; }
    svg { flex: none; inline-size: 1em; block-size: 1em; fill: none; stroke: currentColor; stroke-width: 2.5;
      stroke-linecap: round; stroke-linejoin: round; }
  `,
})
export class ClassHere {}
