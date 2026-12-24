import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ChapterProgress } from '../../core/api/exam.service';
import { ChapterStars } from './chapter-stars';

/** Chapters as a child sees them, each a link to its page: of an exam on Home (docs#66) or of My book (docs#121). */
@Component({
  selector: 'app-chapter-list',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, ChapterStars],
  template: `
    <ul class="chapters">
      @for (c of chapters(); track c.code) {
        <li>
          <a [routerLink]="['/chapter', c.code]" [class.current]="c.code === current()">
            <span class="title">{{ c.number }}. {{ c.title }}</span>
            @if (c.progress !== undefined) {
              <app-chapter-stars [progress]="c.progress" />
            } @else {
              <span class="muted">Use your book</span>
            }
            @if (c.readyAt) {
              <span class="ready">🏅 Chapter ready</span>
            }
            @if (c.code === current()) {
              <span class="here">📍 Our class is here</span>
            }
          </a>
        </li>
      }
    </ul>
  `,
  styles: `
    .chapters { list-style: none; margin: 0; padding: 0; display: grid; gap: 0.5rem; }
    a { display: flex; flex-wrap: wrap; align-items: center; gap: 0.25rem 0.75rem; min-height: var(--ss-tap);
      box-sizing: border-box; padding: 0.5rem 0.75rem; border: 3px solid transparent; border-radius: 0.75rem;
      background: var(--ss-cream); color: var(--ss-ink); text-decoration: none; }
    a.current { border-color: var(--ss-blue); background: #e8eefc; }
    a:focus-visible { outline: 3px solid var(--ss-sun); outline-offset: 2px; }
    .title { flex: 1 1 100%; font-weight: 600; overflow-wrap: anywhere; }
    .muted { color: var(--ss-slate); }
    .ready { font-size: 0.85rem; font-weight: 700; padding: 0.2rem 0.6rem; border-radius: 999px; background: #dff3e4;
      color: var(--ss-green); }
    .here { font-size: 0.9rem; font-weight: 700; color: var(--ss-blue); }
  `,
})
export class ChapterList {
  readonly chapters = input.required<ChapterProgress[]>();
  /** Code of the chapter the class is on, if any. */
  readonly current = input<string>();
}
