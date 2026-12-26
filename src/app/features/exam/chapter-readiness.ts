import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { ChapterProgress } from '../../core/api/exam.service';

type Status = 'ready' | 'notReady' | 'behind';

/** Words and a line icon on a 24 by 24 grid, so a label never speaks by colour alone. */
const LABEL: Record<Status, { text: string; icon: string }> = {
  ready: { text: 'Chapter ready', icon: 'M3 12a9 9 0 1 0 18 0a9 9 0 1 0-18 0M8 12l3 3 5-6' },
  notReady: { text: 'Not ready', icon: 'M3 12a9 9 0 1 0 18 0a9 9 0 1 0-18 0M12 7v6M12 16.5v.01' },
  behind: { text: 'Behind', icon: 'M3 12a9 9 0 1 0 18 0a9 9 0 1 0-18 0M12 7v5l3 2' },
};

/** What the API says about a chapter (ready, not ready) or a subject (behind), for a parent. */
@Component({
  selector: 'app-status-label',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<svg viewBox="0 0 24 24" aria-hidden="true"><path [attr.d]="label().icon" /></svg>{{ label().text }}`,
  styles: `
    :host { flex: 0 1 auto; min-width: 0; display: inline-flex; align-items: center; gap: 0.3rem; padding: 0.15rem 0.6rem; border: 1px solid;
      border-radius: var(--ss-radius-full); font-size: 0.875rem; font-weight: 700; color: var(--ss-ink); }
    :host(.ready) { background: var(--ss-green); border-color: var(--ss-green); color: #fff; }
    :host(.notReady) { background: var(--ss-coral); border-color: var(--ss-coral); }
    :host(.behind) { background: var(--ss-sun); border-color: var(--ss-star-edge); }
    svg { flex: none; inline-size: 1.1rem; block-size: 1.1rem; fill: none; stroke: currentColor; stroke-width: 2;
      stroke-linecap: round; stroke-linejoin: round; }
  `,
  host: { '[class]': 'status()' },
})
export class StatusLabel {
  readonly status = input.required<Status>();
  protected readonly label = computed(() => LABEL[this.status()]);
}

/** A chapter of an exam as a parent sees it (docs#150): title, label and bar, then what the page adds. */
@Component({
  selector: 'app-chapter-readiness',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [StatusLabel],
  template: `
    <div class="top">
      <h3>{{ chapter().number }}. {{ chapter().title }}</h3>
      @if (status(); as s) {
        <app-status-label [status]="s" />
      }
    </div>
    @if (chapter().progress !== undefined) {
      <div class="meter" role="progressbar" [attr.aria-label]="'Progress in ' + chapter().title"
           [attr.aria-valuenow]="chapter().progress" aria-valuemin="0" aria-valuemax="100">
        <span [class]="status()" [style.width.%]="chapter().progress"></span>
      </div>
    } @else {
      <p>No questions in the app yet. Use the book for this chapter.</p>
    }
    <ng-content />
  `,
  styles: `
    :host { display: block; box-sizing: border-box; padding: 0.75rem 1rem; border: 2px solid var(--ss-line);
      border-radius: var(--ss-radius-md); background: #fff; }
    .top { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0.25rem 0.75rem; }
    h3 { flex: 1 1 8rem; min-width: 0; margin: 0; font-size: 1.05rem; overflow-wrap: anywhere; }
    p { margin: 0.25rem 0 0; font-size: 0.9rem; color: var(--ss-slate); }
    .meter { height: 0.75rem; margin: 0.5rem 0 0.25rem; border-radius: var(--ss-radius-full); background: var(--ss-line);
      overflow: hidden; }
    .meter span { display: block; height: 100%; border-radius: inherit; background: var(--ss-blue); }
    .meter .ready { background: var(--ss-green); }
    .meter .notReady { background: var(--ss-coral); }
  `,
})
export class ChapterReadiness {
  readonly chapter = input.required<ChapterProgress>();
  /** Not ready comes first: a badge once earned stays, even if progress falls later. */
  protected readonly status = computed<Status | null>(() =>
    this.chapter().notReady ? 'notReady' : this.chapter().readyAt ? 'ready' : null);
}
