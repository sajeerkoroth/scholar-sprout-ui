import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { MediaUrlPipe } from '../../core/api/media-url';
import { PassageEvidence, PassagePage } from '../../core/api/passage.service';
import { proofOf } from './story-text';

/** Where the story proves the answer (docs#179): the page's picture and the sentence, marked. */
@Component({
  selector: 'app-story-proof',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MediaUrlPipe],
  template: `
    <section aria-label="In the story">
      <img [src]="page().picture.url | mediaUrl" [alt]="page().picture.alt" />
      <div>
        <h2>Look, the story says:</h2>
        @for (p of proof(); track $index) {
          <p>@for (s of p; track $index) {@if (s.marked) {<mark>{{ s.pieces[0].text }}</mark>} @else {{{ s.pieces[0].text }}}{{ ' ' }}}</p>
        }
      </div>
    </section>
  `,
  styles: `
    section { display: flex; flex-wrap: wrap; align-items: center; gap: 0.75rem 1rem; padding: 1rem; border: 2px solid var(--ss-line);
      border-radius: var(--ss-radius-lg); background: #fff; }
    img { flex: 1 1 8rem; inline-size: 8rem; min-inline-size: 0; max-inline-size: 14rem; block-size: 8rem; object-fit: contain; }
    div { flex: 2 1 12rem; min-inline-size: 0; }
    h2 { margin: 0 0 0.25rem; font-size: 1.1rem; }
    p { margin: 0; font-size: 1.2rem; overflow-wrap: anywhere; }
    mark { padding: 0.1em 0.15em; border-radius: 0.25em; background: var(--ss-sun); color: var(--ss-ink); font-weight: 700;
      box-decoration-break: clone; -webkit-box-decoration-break: clone; }
  `,
})
export class StoryProof {
  readonly page = input.required<PassagePage>();
  readonly evidence = input.required<PassageEvidence>();
  protected readonly proof = computed(() => proofOf(this.page(), this.evidence()));
}
