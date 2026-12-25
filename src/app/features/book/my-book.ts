import { ChangeDetectionStrategy, Component, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { switchMap } from 'rxjs';
import { BookProgress, BookService } from '../../core/api/book.service';
import { GradeBandService } from '../../core/band/grade-band.service';
import { ChapterList } from '../exam/chapter-list';
import { bookLabel, failText } from '../exam/exam-text';

/** My book (docs#121): every chapter of the child's school textbook in book order, with stars. */
@Component({
  selector: 'app-my-book',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, ChapterList],
  template: `
    <main class="card">
      <a class="back" routerLink="/">‹ Home</a>
      @if (book(); as b) {
        <h1>{{ bookLabel(b) }}</h1>
        @if (!b.currentChapter) {
          <p>Which chapter is your class on? Open it, then tap “We're on this chapter”.</p>
        }
        <app-chapter-list [chapters]="b.chapters" [current]="b.currentChapter?.code" />
      } @else if (error()) {
        <p class="error" role="alert">{{ error() }}</p>
        <button type="button" (click)="load()">Try again</button>
      } @else {
        <p class="muted" role="status">Loading…</p>
      }
    </main>
  `,
  styleUrl: '../exam/exam.scss',
  styles: `.back { min-height: var(--ss-tap); }`,
})
export class MyBook implements OnInit {
  private readonly api = inject(BookService);
  private readonly band = inject(GradeBandService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly bookLabel = bookLabel;
  protected readonly book = signal<BookProgress | null>(null);
  protected readonly error = signal<string | null>(null);

  ngOnInit() {
    this.load();
  }

  protected load() {
    this.error.set(null);
    this.band.load().pipe(switchMap(() => this.api.mine()), takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (b) => (b ? this.book.set(b) : this.router.navigateByUrl('/')),
      error: (e) => {
        if ([401, 403, 404].includes(e.status)) this.router.navigateByUrl('/');
        else this.error.set(failText(e.status));
      },
    });
  }
}
