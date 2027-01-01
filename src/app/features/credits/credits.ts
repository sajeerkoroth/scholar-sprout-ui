import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { ContentService, PictureCredit } from '../../core/api/content.service';
import { MediaUrlPipe } from '../../core/api/media-url';
import { failText } from '../exam/exam-text';

/** The pictures of one story share their credit word for word, so they get one entry (docs#179). */
const oncePerWork = (all: PictureCredit[]) => {
  const key = (c: PictureCredit) => [c.credit, c.licence, c.sourceUrl, c.changes].join('|');
  return [...new Map([...all].reverse().map((c) => [key(c), c])).values()].reverse();
};

/**
 * The pictures by others and the credit each asks for (docs#182), /credits. Their sources are written out, not linked: the
 * app has no links to other sites for children.
 */
@Component({
  selector: 'app-credits',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, MediaUrlPipe],
  template: `
    <main class="card">
      <a class="back" routerLink="/">‹ Home</a>
      <h1>Who made the pictures?</h1>
      @if (credits(); as all) {
        <p>We made most pictures ourselves.{{ all.length ? ' Thank you to the people who made these:' : '' }}</p>
        <ul>
          @for (c of all; track c.url) {
            <li class="soft">
              <img [src]="c.url | mediaUrl" [alt]="c.alt" loading="lazy" />
              <div>
                <p>{{ c.credit }}</p>
                @if (c.licence !== 'NASA') {
                  <p class="muted">Licence: {{ c.licence }}{{ licenceUrl(c.licence) }}</p>
                }
                @if (c.changes) {
                  <p class="muted">Changed: {{ c.changes }}</p>
                }
                @if (c.sourceUrl) {
                  <p class="muted">From: {{ c.sourceUrl }}</p>
                }
              </div>
            </li>
          }
        </ul>
      } @else if (error()) {
        <p class="error" role="alert">{{ error() }}</p>
        <button type="button" (click)="load()">Try again</button>
      } @else {
        <p class="muted" role="status">Loading…</p>
      }
    </main>
  `,
  styleUrl: '../book/book.scss',
  styles: `
    h1 { margin-block-end: 0.75rem; }
    ul { display: grid; gap: 1rem; margin: 1rem 0 0; padding: 0; list-style: none; }
    li { display: flex; flex-wrap: wrap; gap: 1rem; align-items: center; }
    li div { flex: 1 1 12rem; min-width: 0; display: grid; gap: 0.25rem; }
    img { flex: none; inline-size: 6rem; block-size: 6rem; object-fit: contain; }
    button { min-height: var(--ss-tap); margin-top: 0.75rem; }
  `,
})
export class Credits {
  private readonly api = inject(ContentService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly credits = signal<PictureCredit[] | null>(null);
  protected readonly error = signal<string | null>(null);

  constructor() {
    this.load();
  }

  protected load() {
    this.error.set(null);
    this.api.pictureCredits().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (all) => this.credits.set(oncePerWork(all)),
      error: (e) => this.error.set(failText(e.status)),
    });
  }

  /** CC BY asks for the address of the licence: "CC BY 4.0" is at creativecommons.org/licenses/by/4.0. */
  protected licenceUrl(licence: string) {
    const version = /^CC BY (\d\.\d)$/.exec(licence)?.[1];
    return version ? `, creativecommons.org/licenses/by/${version}` : '';
  }
}
