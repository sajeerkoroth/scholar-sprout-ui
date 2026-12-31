import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { ItemPreview } from '../../core/api/content.service';
import { MediaUrlPipe } from '../../core/api/media-url';

interface Option {
  text?: string;
  media?: { url: string; alt: string };
  correct: boolean;
  errorTag?: string;
}

/**
 * ADMIN preview of one item: the question as a child would see it (text and image), then the answers.
 * Display only. The M3 practice screen will show items without the answers.
 */
@Component({
  selector: 'app-item-preview',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MediaUrlPipe],
  template: `
    @let it = item();
    <article>
      <p class="meta">{{ it.skillCode }} · {{ it.type }} · difficulty {{ it.difficulty }} · v{{ it.version }}</p>
      <p class="stem">{{ it.stem.text }}</p>
      @if (it.stem.media; as media) {
        <img [src]="media.url | mediaUrl" [alt]="media.alt" />
        <p class="alt"><span>Alt text:</span> {{ media.alt }}</p>
      }
      @if (options().length) {
        <ul>
          @for (o of options(); track $index) {
            <li [class.correct]="o.correct">
              <span>
                @if (o.media; as m) {
                  <img [src]="m.url | mediaUrl" [alt]="m.alt" />
                }
                {{ o.text }}
              </span>
              <span class="tag">{{ o.correct ? '✓ correct' : o.errorTag }}</span>
            </li>
          }
        </ul>
      } @else if (answer() !== null) {
        <p>Answer: <strong>{{ answer() }}</strong></p>
      }
      <p><span class="label">Hint:</span> {{ it.hint }}</p>
      <p><span class="label">Explanation:</span> {{ it.explanation }}</p>
    </article>
  `,
  styles: `
    article { margin-top: 1rem; }
    .meta { color: var(--ss-slate); font-size: 0.85rem; margin: 0 0 0.75rem; }
    .stem { font-size: 1.25rem; font-weight: 600; margin: 0 0 0.75rem; }
    img { display: block; width: 100%; max-width: 22rem; height: auto; margin: 0 auto 0.5rem; }
    .alt { font-size: 0.85rem; color: var(--ss-slate); }
    .alt span, .label { font-weight: 600; }
    ul { list-style: none; margin: 1rem 0; padding: 0; display: grid; gap: 0.5rem; }
    li { display: flex; justify-content: space-between; align-items: center; gap: 0.75rem; min-height: 44px;
      padding: 0.5rem 0.75rem; border-radius: 0.75rem; background: var(--ss-cream); }
    li.correct { outline: 2px solid var(--ss-teal); }
    .tag { font-size: 0.8rem; font-weight: 600; color: var(--ss-teal); }
  `,
})
export class ItemPreviewView {
  readonly item = input.required<ItemPreview>();

  protected readonly options = computed(() => {
    const options = this.item().body['options'];
    return Array.isArray(options) ? (options as Option[]) : [];
  });

  protected readonly answer = computed(() => {
    const body = this.item().body;
    return body['answer'] ?? body['word'] ?? null;
  });
}
