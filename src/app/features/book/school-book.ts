import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { forkJoin, map, Observable, of, switchMap } from 'rxjs';
import { BookService } from '../../core/api/book.service';
import { Chapter, ExamService, ExamSubjectName } from '../../core/api/exam.service';
import { ChildSummary, FamilyService } from '../../core/api/family.service';
import { bookKey, booksOf, childLabel, failText } from '../exam/exam-text';

/** Book mode starts with Maths (docs#119). */
const SUBJECT: ExamSubjectName = 'MATHS';
/** The choice "My book is not listed". */
const NONE = '';

/**
 * A parent says which textbook the child's school uses and which chapter the class is on (docs#119). With no book the
 * child practises by skill, as before. Nothing the child has learned or earned depends on it.
 */
@Component({
  selector: 'app-school-book',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink],
  template: `
    <main class="card">
      <a class="back" routerLink="/">‹ Home</a>
      @if (child(); as kid) {
        <h1>School book</h1>
        <p class="muted">{{ childLabel(kid.grade) }}</p>
        <form (submit)="save($event)">
          <h2>Maths</h2>
          <fieldset [disabled]="saving()">
            <legend>Which textbook does the school use?</legend>
            <ul class="plain">
              @for (b of books(); track b.key) {
                <li class="pick">
                  <label>
                    <input type="radio" name="book" [value]="b.key" [checked]="book() === b.key" (change)="pick(b.key)" />
                    <span>{{ b.name }}<br /><span class="muted small">{{ b.publisher }}</span></span>
                  </label>
                </li>
              }
              <li class="pick">
                <label>
                  <input type="radio" name="book" value="" [checked]="book() === ''" (change)="pick('')" />
                  <span>My book is not listed<br /><span class="muted small">Practice by topic, as now</span></span>
                </label>
              </li>
            </ul>
          </fieldset>
          @if (book()) {
            <label class="field">Which chapter is the class on?
              <select name="chapter" [disabled]="saving()" (change)="choose($event)">
                <option value="" [selected]="!chapter()">Not sure yet</option>
                @for (c of chapters(); track c.code) {
                  <option [value]="c.code" [selected]="chapter() === c.code">{{ c.number }}. {{ c.title }}</option>
                }
              </select>
            </label>
          }
          <p class="muted">You can change the book at any time. Your child keeps all their progress and points.</p>
          <div class="save">
            @if (error(); as error) {
              <p class="error" role="alert">{{ error }}</p>
            }
            <p role="status">{{ saved() ? '✓ Saved' : '' }}</p>
            <button type="submit" [disabled]="saving()">Save</button>
          </div>
        </form>
      } @else if (error()) {
        <p class="error" role="alert">{{ error() }}</p>
        <button type="button" (click)="load()">Try again</button>
      } @else {
        <p class="muted" role="status">Loading…</p>
      }
    </main>
  `,
  styleUrl: '../exam/parent.scss',
})
export class SchoolBook implements OnInit {
  private readonly api = inject(BookService);
  private readonly exams = inject(ExamService);
  private readonly family = inject(FamilyService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly childId = inject(ActivatedRoute).snapshot.paramMap.get('childId')!;
  protected readonly childLabel = childLabel;
  protected readonly child = signal<ChildSummary | null>(null);
  private readonly all = signal<Chapter[]>([]);
  protected readonly books = computed(() => booksOf(this.all()));
  /** Key of the picked book; empty when the school's book is not listed. */
  protected readonly book = signal(NONE);
  protected readonly chapters = computed(() => this.all().filter((c) => bookKey(c) === this.book()));
  /** Code of the current chapter; empty when it is not set. */
  protected readonly chapter = signal('');
  protected readonly saving = signal(false);
  protected readonly saved = signal(false);
  protected readonly error = signal<string | null>(null);

  ngOnInit() {
    this.load();
  }

  protected load() {
    this.error.set(null);
    this.family.listMyChildren().pipe(
      map((kids) => kids.find((k) => k.id === this.childId) ?? null),
      switchMap((kid) => kid
        ? forkJoin({ kid: of(kid), chapters: this.exams.listChapters(kid.grade, SUBJECT), books: this.api.ofChild(kid.id) })
        : of(null)),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe({
      next: (r) => {
        if (!r) {
          this.router.navigateByUrl('/');
          return;
        }
        const now = r.books.find((b) => b.subject === SUBJECT);
        this.all.set(r.chapters);
        this.book.set(now ? bookKey(now) : NONE);
        this.chapter.set(now?.currentChapter?.code ?? '');
        this.child.set(r.kid);
      },
      error: (e) => this.fail(e.status),
    });
  }

  /** Each book has its own chapters, so the chapter is picked again. */
  protected pick(key: string) {
    this.book.set(key);
    this.chapter.set('');
    this.saved.set(false);
  }

  protected choose(event: Event) {
    this.chapter.set((event.target as HTMLSelectElement).value);
    this.saved.set(false);
  }

  protected save(event: Event) {
    event.preventDefault();
    if (this.saving()) return;
    const book = this.books().find((b) => b.key === this.book());
    // Saving again after only the first call worked repeats it, which changes nothing.
    const calls: Observable<unknown> = book
      ? this.api.set(this.childId, SUBJECT, { publisher: book.publisher, book: book.name }).pipe(
          switchMap(() => this.api.setChapter(this.childId, SUBJECT, this.chapter() || undefined)))
      : this.api.clear(this.childId, SUBJECT);
    this.saving.set(true);
    this.saved.set(false);
    this.error.set(null);
    calls.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.saving.set(false);
        this.saved.set(true);
      },
      error: (e) => {
        this.saving.set(false);
        this.fail(e.status);
      },
    });
  }

  private fail(status: number) {
    if ([401, 403, 404].includes(status)) this.router.navigateByUrl('/');
    else this.error.set(status === 400 ? 'This book has changed. Go back and open this page again.' : failText(status));
  }
}
