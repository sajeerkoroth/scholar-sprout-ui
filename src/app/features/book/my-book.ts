import { ChangeDetectionStrategy, Component, computed, DestroyRef, effect, inject, input, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { Subscription, switchMap } from 'rxjs';
import { BookProgress, BookService } from '../../core/api/book.service';
import { GradeBandService } from '../../core/band/grade-band.service';
import { WideScreen } from '../../core/layout/wide-screen';
import { ChapterStars } from '../exam/chapter-stars';
import { failText } from '../exam/exam-text';
import { subjectOfPath } from '../../core/subjects';
import { currentChapterOf } from '../home/subject-card';
import { FindLink } from '../topic/find-link';
import { BookChapters } from './book-chapters';
import { BookTitle } from './book-title';
import { ClassHere } from './class-here';

/**
 * My book (docs#121, #148): the chapter the class is on first, then every chapter of the child's school textbook in book
 * order, with stars. A wide screen opens the class's chapter at once: its page has the same list beside it.
 */
@Component({
  selector: 'app-my-book',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, BookChapters, BookTitle, ChapterStars, ClassHere, FindLink],
  template: `
    <main class="card" [class.wide]="wide.on()">
      @if (subject() === 'english') {
        <a class="back" routerLink="/english">‹ English</a>
      } @else {
        <a class="back" routerLink="/">‹ Home</a>
      }
      @if (shown(); as b) {
        <h1><app-book-title [book]="b" /></h1>
        <app-find-link [subject]="b.subject" />
        <div [class.split]="wide.on()">
          @if (wide.on()) {
            <app-book-chapters [chapters]="b.chapters" />
          }
          <section class="soft top" aria-labelledby="top-title">
            @if (current(); as c) {
              <app-class-here />
              <h2 id="top-title">{{ c.number }}. {{ c.title }}</h2>
              @if (c.progress !== undefined) {
                <app-chapter-stars [progress]="c.progress" />
              } @else {
                <p class="muted">Use your book</p>
              }
              <a class="start" [routerLink]="['/chapter', c.code]">Continue</a>
            } @else {
              <h2 id="top-title">Which chapter is your class on?</h2>
              <p>Open it, then tap “We're on this chapter”.</p>
            }
          </section>
          @if (!wide.on()) {
            <app-book-chapters [chapters]="b.chapters" [current]="current()?.code" />
          }
        </div>
      } @else if (error()) {
        <p class="error" role="alert">{{ error() }}</p>
        <button type="button" class="again" (click)="load()">Try again</button>
      } @else {
        <p class="muted" role="status">Loading…</p>
      }
    </main>
  `,
  styleUrl: './book.scss',
  styles: `
    app-find-link { margin-block-start: 0.75rem; }
    .top { display: grid; justify-items: start; gap: 0.5rem; background: var(--ss-blue-soft); border-color: var(--ss-line-white); }
    .top h2 { font-size: 1.4rem; }
    .start { justify-self: stretch; margin-top: 0.25rem; }
    .card:not(.wide) .top { margin-block: 1rem 1.5rem; }
    .again { min-height: var(--ss-tap); margin-top: 1rem; }
  `,
})
export class MyBook {
  private readonly api = inject(BookService);
  private readonly band = inject(GradeBandService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly wide = inject(WideScreen);

  /** Route param of /my-book/:subject. */
  readonly subject = input.required<string>();

  private reading?: Subscription;
  private readonly book = signal<BookProgress | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly current = computed(() => {
    const b = this.book();
    return b ? currentChapterOf(b) : undefined;
  });
  /** Nothing while a wide screen goes on to the class's chapter. */
  protected readonly shown = computed(() => (this.wide.on() && this.current() ? null : this.book()));

  constructor() {
    effect(() => {
      this.subject(); // the router keeps this component when only the subject changes
      untracked(() => this.load());
    });
    effect(() => {
      const c = this.current();
      // Replaced, so Back leaves Maths instead of coming here again.
      if (c && this.wide.on()) {
        this.router.navigateByUrl(this.router.createUrlTree(['/chapter', c.code]), { replaceUrl: true })
          .catch(() => this.error.set(failText(0))); // the page itself did not load
      }
    });
  }

  protected load() {
    this.error.set(null);
    this.book.set(null);
    this.reading?.unsubscribe(); // a late answer about another subject is dropped
    const subject = subjectOfPath(this.subject());
    if (!subject) {
      this.router.navigateByUrl('/');
      return;
    }
    this.reading = this.band.load().pipe(switchMap(() => this.api.mine(subject)), takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (b) => (b ? this.book.set(b) : this.router.navigateByUrl('/')),
      error: (e) => {
        if ([401, 403, 404].includes(e.status)) this.router.navigateByUrl('/');
        else this.error.set(failText(e.status));
      },
    });
  }
}
