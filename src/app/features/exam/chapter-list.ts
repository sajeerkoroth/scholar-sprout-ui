import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ChapterProgress } from '../../core/api/exam.service';
import { ChapterStars } from './chapter-stars';

/** Chapters as a child sees them, each a link to its page: of an exam on Home (docs#66). */
@Component({
  selector: 'app-chapter-list',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, ChapterStars],
  template: `
    <ul class="chapters">
      @for (c of chapters(); track c.code) {
        <li>
          <a [routerLink]="['/chapter', c.code]">
            <span class="title">{{ c.number }}. {{ c.title }}</span>
            @if (c.progress !== undefined) {
              <app-chapter-stars [progress]="c.progress" />
            } @else {
              <span class="muted">Use your book</span>
            }
            @if (c.readyAt) {
              <span class="ready">🏅 Chapter ready</span>
            }
          </a>
        </li>
      }
    </ul>
  `,
  styles: `
    .chapters { list-style: none; margin: 0; padding: 0; display: grid; gap: 0.5rem;
      grid-template-columns: repeat(auto-fit, minmax(min(16rem, 100%), 1fr)); }
    a { display: flex; flex-wrap: wrap; align-items: center; gap: 0.25rem 0.75rem; min-height: var(--ss-tap);
      box-sizing: border-box; padding: 0.5rem 0.75rem; border: 2px solid var(--ss-line-strong); border-radius: var(--ss-radius);
      background: var(--ss-cream); color: var(--ss-ink); text-decoration: none; }
    .title { flex: 1 1 100%; font-weight: 600; overflow-wrap: anywhere; }
    .muted { color: var(--ss-slate); }
    .ready { font-size: 0.85rem; font-weight: 700; padding: 0.2rem 0.6rem; border-radius: 999px; background: var(--ss-green-soft);
      color: var(--ss-green); }
  `,
})
export class ChapterList {
  readonly chapters = input.required<ChapterProgress[]>();
}
