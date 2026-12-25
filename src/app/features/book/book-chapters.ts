import { afterRenderEffect, ChangeDetectionStrategy, Component, ElementRef, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ChapterProgress } from '../../core/api/exam.service';
import { ChapterStars } from '../exam/chapter-stars';
import { ClassHere } from './class-here';

/** Every chapter of the child's book (docs#148): on the book page, and beside the open chapter on a wide screen. */
@Component({
  selector: 'app-book-chapters',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, ChapterStars, ClassHere],
  template: `
    <h2 id="chapters-title">Chapters</h2>
    <nav aria-labelledby="chapters-title">
      <ul>
        @for (c of chapters(); track c.code) {
          <li>
            <a [routerLink]="['/chapter', c.code]" [class.current]="c.code === current()" [class.open]="c.code === open()"
               [attr.aria-current]="c.code === open() ? 'page' : null">
              <span class="text">
                <span class="title">{{ c.number }}. {{ c.title }}</span>
                @if (c.code === current()) {
                  <app-class-here />
                }
                @if (c.progress !== undefined) {
                  <app-chapter-stars [progress]="c.progress" />
                } @else {
                  <span class="muted">Use your book</span>
                }
                @if (c.readyAt) {
                  <span class="ready">🏅 Chapter ready</span>
                }
              </span>
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7" /></svg>
            </a>
          </li>
        }
      </ul>
    </nav>
  `,
  styles: `
    :host { display: block; }
    h2 { margin: 0 0 0.5rem; font-size: 1.2rem; color: var(--ss-blue); }
    ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 0.5rem; }
    a { display: flex; align-items: center; gap: 0.75rem; box-sizing: border-box; min-block-size: var(--ss-tap);
      padding: 0.75rem 1rem; border: 2px solid var(--ss-line-strong); border-radius: var(--ss-radius-md); background: #fff;
      color: var(--ss-ink); text-decoration: none; }
    a.current { border: 3px solid var(--ss-blue); }
    a.open { background: var(--ss-blue-soft); }
    .text { flex: 1; min-inline-size: 0; display: flex; flex-wrap: wrap; align-items: center; gap: 0.25rem 0.75rem; }
    .title { flex: 1 1 100%; font-weight: 700; overflow-wrap: anywhere; }
    .muted { color: var(--ss-slate); }
    .ready { font-size: 0.85rem; font-weight: 700; padding: 0.2rem 0.6rem; border-radius: 1rem; background: var(--ss-green-soft);
      color: var(--ss-green); }
    svg { flex: none; inline-size: 1.5rem; block-size: 1.5rem; fill: none; stroke: var(--ss-slate); stroke-width: 2;
      stroke-linecap: round; stroke-linejoin: round; }
    .open svg { stroke: var(--ss-blue); }
  `,
})
export class BookChapters {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  readonly chapters = input.required<ChapterProgress[]>();
  /** Code of the chapter the class is on, if any. */
  readonly current = input<string>();
  /** Code of the chapter shown beside the list, if any. */
  readonly open = input<string>();

  constructor() {
    // Beside a chapter the list scrolls by itself: the open one must be in sight. Only the list moves, never the page.
    afterRenderEffect(() => {
      if (!this.open()) return;
      const row = this.host.querySelector('a.open')?.getBoundingClientRect();
      const box = this.host.getBoundingClientRect();
      if (row && row.top < box.top) this.host.scrollTop += row.top - box.top - 8;
      else if (row && row.bottom > box.bottom) this.host.scrollTop += row.bottom - box.bottom + 8;
    });
  }
}
