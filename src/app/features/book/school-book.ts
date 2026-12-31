import { ChangeDetectionStrategy, Component, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { concat, defer, forkJoin, map, Observable, of, switchMap, tap } from 'rxjs';
import { BookService } from '../../core/api/book.service';
import { Chapter, ExamService, ExamSubjectName } from '../../core/api/exam.service';
import { ChildSummary, FamilyService } from '../../core/api/family.service';
import { SUBJECT_LABEL, SUBJECTS } from '../../core/subjects';
import { Book, bookKey, booksOf, childLabel, failText } from '../exam/exam-text';

/** The choice "My book is not listed". */
const NONE = '';

/** The choices of one subject. */
interface Row {
  subject: ExamSubjectName;
  all: Chapter[];
  books: Book[];
  /** Key of the picked book; empty when the school's book is not listed. */
  book: string;
  /** Code of the current chapter; empty when it is not set. */
  chapter: string;
  /** Changed since it was read or saved. Only these are saved, so a chapter the child has set since stays. */
  changed: boolean;
}

/**
 * A parent says for each subject which textbook the child's school uses and which chapter the class is on (docs#119, #171).
 * A subject with no book, saved or in the app, is left out, except Maths. With no book the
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
          @for (r of rows(); track r.subject) {
            <section role="group" [attr.aria-labelledby]="'title-' + r.subject">
              <h2 [id]="'title-' + r.subject">{{ subjectLabel[r.subject] }}</h2>
              <fieldset [disabled]="saving()">
                <legend>Which textbook does the school use?</legend>
                <ul class="plain">
                  @for (b of r.books; track b.key) {
                    <li class="pick">
                      <label>
                        <input type="radio" [name]="'book-' + r.subject" [value]="b.key" [checked]="r.book === b.key"
                               (change)="pick(r.subject, b.key)" />
                        <span>{{ b.name }}<br /><span class="muted small">{{ b.publisher }}</span></span>
                      </label>
                    </li>
                  }
                  <li class="pick">
                    <label>
                      <input type="radio" [name]="'book-' + r.subject" value="" [checked]="r.book === ''" (change)="pick(r.subject, '')" />
                      <span>My book is not listed<br /><span class="muted small">Practice by topic, as now</span></span>
                    </label>
                  </li>
                </ul>
              </fieldset>
              @if (r.book) {
                <label class="field">Which chapter is the class on?
                  <select [name]="'chapter-' + r.subject" [disabled]="saving()" (change)="choose(r.subject, $event)">
                    <option value="" [selected]="!r.chapter">Not sure yet</option>
                    @for (c of chaptersOf(r); track c.code) {
                      <option [value]="c.code" [selected]="r.chapter === c.code">{{ c.number }}. {{ c.title }}</option>
                    }
                  </select>
                </label>
              }
            </section>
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
  protected readonly rows = signal<Row[]>([]);
  protected readonly subjectLabel = SUBJECT_LABEL;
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
        ? forkJoin({ kid: of(kid), books: this.api.ofChild(kid.id),
            chapters: forkJoin(SUBJECTS.map((s) => this.exams.listChapters(kid.grade, s))) })
        : of(null)),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe({
      next: (r) => {
        if (!r) {
          this.router.navigateByUrl('/');
          return;
        }
        this.rows.set(SUBJECTS.map((subject, i) => {
          const now = r.books.find((b) => b.subject === subject);
          return {
            subject, all: r.chapters[i], books: booksOf(r.chapters[i]), book: now ? bookKey(now) : NONE,
            chapter: now?.currentChapter?.code ?? '', changed: false,
          };
        }).filter((row) => row.books.length || row.book || row.subject === 'MATHS'));
        this.child.set(r.kid);
      },
      error: (e) => this.fail(e.status),
    });
  }

  protected chaptersOf(row: Row) {
    return row.all.filter((c) => bookKey(c) === row.book);
  }

  /** Each book has its own chapters, so the chapter is picked again. */
  protected pick(subject: ExamSubjectName, book: string) {
    this.change(subject, { book, chapter: '', changed: true });
    this.saved.set(false);
  }

  protected choose(subject: ExamSubjectName, event: Event) {
    this.change(subject, { chapter: (event.target as HTMLSelectElement).value, changed: true });
    this.saved.set(false);
  }

  protected save(event: Event) {
    event.preventDefault();
    if (this.saving()) return;
    // One subject after the other. When one fails, saving again starts with it: those before it are saved.
    const calls = this.rows().filter((r) => r.changed).map((r) => defer(() => this.saveRow(r)).pipe(
      tap({ complete: () => this.change(r.subject, { changed: false }) })));
    this.saving.set(true);
    this.saved.set(false);
    this.error.set(null);
    concat(...calls).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      complete: () => {
        this.saving.set(false);
        this.saved.set(true);
      },
      error: (e) => {
        this.saving.set(false);
        this.fail(e.status);
      },
    });
  }

  private saveRow(r: Row): Observable<unknown> {
    const book = r.books.find((b) => b.key === r.book);
    return book
      ? this.api.set(this.childId, r.subject, { publisher: book.publisher, book: book.name }).pipe(
          switchMap(() => this.api.setChapter(this.childId, r.subject, r.chapter || undefined)))
      : this.api.clear(this.childId, r.subject);
  }

  private change(subject: ExamSubjectName, to: Partial<Row>) {
    this.rows.update((rows) => rows.map((r) => (r.subject === subject ? { ...r, ...to } : r)));
  }

  private fail(status: number) {
    if ([401, 403, 404].includes(status)) this.router.navigateByUrl('/');
    else this.error.set(status === 400 ? 'This book has changed. Go back and open this page again.' : failText(status));
  }
}
