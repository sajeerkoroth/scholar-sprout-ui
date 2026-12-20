import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { ContentService, DiagramSample } from '../../core/api/content.service';
import { DiagramSrcPipe } from '../../core/api/diagram-src';

/**
 * ADMIN: one sample of each diagram kind the API draws for generated items (docs#61), shown the way the player
 * shows them, with their alt text, so they can be checked at phone width.
 */
@Component({
  selector: 'app-diagram-samples',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DiagramSrcPipe],
  template: `
    <h2>Diagram samples</h2>
    @if (samples(); as samples) {
      <ul>
        @for (s of samples; track $index) {
          <li>
            <p class="kind">{{ s.kind }}</p>
            <img [src]="s.diagram.svg | diagramSrc" [alt]="s.diagram.alt" />
            <p class="alt"><span>Alt text:</span> {{ s.diagram.alt }}</p>
          </li>
        }
      </ul>
    } @else if (failed()) {
      <p>Diagram samples could not be loaded.</p>
    }
  `,
  styles: `
    h2 { font-size: 1.1rem; margin: 1.25rem 0 0.5rem; color: var(--ss-blue); }
    ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 1rem; }
    li { padding: 0.75rem; border-radius: 0.75rem; background: var(--ss-cream); }
    .kind { margin: 0 0 0.5rem; font-size: 0.85rem; font-weight: 600; color: var(--ss-slate); }
    img { display: block; box-sizing: border-box; inline-size: 100%; max-inline-size: 20rem; block-size: auto;
      margin: 0 auto 0.5rem; padding: 0.5rem; background: #fff; border-radius: 0.75rem; }
    .alt { margin: 0; font-size: 0.85rem; color: var(--ss-slate); }
    .alt span { font-weight: 600; }
  `,
})
export class DiagramSamples implements OnInit {
  private readonly content = inject(ContentService);

  protected readonly samples = signal<DiagramSample[] | null>(null);
  protected readonly failed = signal(false);

  ngOnInit() {
    this.content.listDiagramSamples().subscribe({
      next: (s) => this.samples.set(s),
      error: () => this.failed.set(true),
    });
  }
}
