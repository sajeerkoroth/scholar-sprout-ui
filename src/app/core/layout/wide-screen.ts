import { DestroyRef, inject, Injectable, signal } from '@angular/core';

/** Room for two halves side by side. The rem part keeps one column when large system text leaves no room for two. */
const WIDE = '(min-width: 1024px) and (min-width: 56rem)';

/** Whether the screen is wide now, for pages that show other things there, not only another layout (docs#148). */
@Injectable({ providedIn: 'root' })
export class WideScreen {
  private readonly query = typeof window !== 'undefined' && window.matchMedia ? window.matchMedia(WIDE) : undefined;
  readonly on = signal(!!this.query?.matches);

  constructor() {
    const update = () => this.on.set(!!this.query?.matches);
    this.query?.addEventListener('change', update);
    inject(DestroyRef).onDestroy(() => this.query?.removeEventListener('change', update));
  }
}
