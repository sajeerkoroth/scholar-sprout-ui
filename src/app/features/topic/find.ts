import { ChangeDetectionStrategy, Component, computed, DestroyRef, effect, inject, input, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { catchError, map, of, Subject, switchMap, timer } from 'rxjs';
import { TopicService, TopicSummary } from '../../core/api/topic.service';
import { GradeBandService } from '../../core/band/grade-band.service';
import { SpeechService } from '../../core/speech/speech.service';
import { SUBJECT_LABEL, subjectOfPath, subjectPath, SUBJECTS } from '../../core/subjects';
import { failText } from '../exam/exam-text';
import { TopicRow } from './topic-row';

/** Long enough not to ask at every letter of a child who types. */
const TYPING_MS = 300;

/**
 * Finding a topic of a subject (docs#190), /find/:subject?q=. The API matches the child's words, misspelt ones too, and
 * orders the answers; with nothing typed it gives topics to start with, so a young child need not type.
 */
@Component({
  selector: 'app-find',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, TopicRow],
  template: `
    <main class="card">
      <a class="back" routerLink="/">‹ Home</a>
      <h1>Find a topic</h1>
      <nav aria-label="Subject">
        @for (s of subjects; track s) {
          <a class="tap" [class.on]="path(s) === subject()" [attr.aria-current]="path(s) === subject() ? 'page' : null"
             [routerLink]="['/find', path(s)]" [queryParams]="{ q: asked() || null }" [replaceUrl]="true">{{ subjectLabel[s] }}</a>
        }
      </nav>
      <form role="search" (submit)="$event.preventDefault(); search(box.value, 0); box.blur()">
        <input #box type="search" [value]="typed()" (input)="search(box.value)" maxlength="60" enterkeyhint="search" autocomplete="off"
               autocapitalize="off" spellcheck="false" [attr.aria-label]="'Find a topic in ' + label()" placeholder="Type a word, like {{ example() }}" />
      </form>
      @if (error(); as text) {
        <p class="error" role="alert">{{ text }}</p>
        <button type="button" (click)="search(typed(), 0)">Try again</button>
      } @else if (topics(); as found) {
        @if (found.length) {
          <h2 role="status">{{ shownFor() ? (found.length === 1 ? '1 topic' : found.length + ' topics') : 'Pick one to start' }}</h2>
          <ul>
            @for (t of found; track t.skillCode) {
              <li><app-topic-row [topic]="t" [q]="shownFor()" /></li>
            }
          </ul>
        } @else if (shownFor()) {
          <p role="status">Nothing found for “{{ shownFor() }}”. Try another word.</p>
        } @else {
          <p role="status">No {{ label() }} topics are ready yet. Come back soon!</p>
        }
        <a class="all" routerLink="/topics">See all topics</a>
      } @else {
        <p class="muted" role="status">Loading…</p>
      }
    </main>
  `,
  styleUrl: '../book/book.scss',
  styles: `
    nav { display: flex; flex-wrap: wrap; gap: 0.5rem; margin-block: 0.75rem; }
    nav a { flex: 1 1 auto; padding-inline: 0.5rem; display: flex; align-items: center; justify-content: center; text-decoration: none; }
    input { box-sizing: border-box; inline-size: 100%; min-block-size: max(var(--ss-tap), 56px); padding: 0.5rem 1.25rem;
      border: 3px solid var(--ss-blue); border-radius: 999px; background: #fff; color: var(--ss-ink); font: inherit; font-size: 1.2rem; }
    input::placeholder { color: var(--ss-slate); opacity: 1; }
    h2 { margin-block: 1.25rem 0.5rem; }
    ul { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.5rem; }
    p { margin-block-start: 1rem; }
    button { min-height: var(--ss-tap); margin-top: 0.75rem; }
    .all { display: inline-flex; align-items: center; min-block-size: var(--ss-tap); margin-block-start: 0.5rem; color: var(--ss-blue); font-weight: 600; }
  `,
})
export class Find {
  private readonly api = inject(TopicService);
  private readonly band = inject(GradeBandService);
  private readonly router = inject(Router);

  /** Route param of /find/:subject. */
  readonly subject = input.required<string>();
  /** What was searched, kept in the address so that Back from a topic shows the same answers. */
  readonly q = input<string>();

  protected readonly subjects = SUBJECTS;
  protected readonly subjectLabel = SUBJECT_LABEL;
  protected readonly path = subjectPath;
  private readonly name = computed(() => subjectOfPath(this.subject()));
  protected readonly label = computed(() => { const s = this.name(); return s ? SUBJECT_LABEL[s] : ''; });
  protected readonly example = computed(() => ({ MATHS: 'clock', ENGLISH: 'spelling', SCIENCE: 'plants' })[this.name() ?? 'MATHS']);

  protected readonly typed = signal('');
  protected readonly topics = signal<TopicSummary[] | null>(null);
  /** The words the topics on screen are for. */
  protected readonly shownFor = signal('');
  protected readonly error = signal<string | null>(null);
  protected readonly asked = computed(() => ready(this.typed()));

  private readonly asks = new Subject<{ words: string; wait: number }>();

  constructor() {
    const speech = inject(SpeechService);
    inject(DestroyRef).onDestroy(() => speech.stop());
    this.asks.pipe(
      switchMap(({ words, wait }) => timer(wait).pipe(
        switchMap(() => this.band.load()),
        switchMap(() => this.api.find(this.name()!, words)),
        map(({ topics }) => ({ topics, words, status: null as number | null })),
        catchError((e: { status?: number }) => of({ topics: null, words, status: e.status ?? 0 })),
      )),
      takeUntilDestroyed(),
    ).subscribe(({ topics, words, status }) => {
      if (topics) {
        this.topics.set(topics);
        this.shownFor.set(words);
        if (words !== (this.q() ?? '')) {
          this.router.navigate([], { queryParams: { q: words || null }, replaceUrl: true });
        }
      } else if ([401, 403, 404].includes(status!)) this.router.navigateByUrl('/');
      else this.error.set(failText(status!));
    });
    effect(() => {
      this.subject(); // the router keeps this component when only the subject changes
      untracked(() => {
        if (!this.name()) {
          this.router.navigateByUrl('/');
          return;
        }
        this.topics.set(null);
        this.search(this.typed() || (this.q() ?? ''), 0);
      });
    });
  }

  protected search(typed: string, wait = TYPING_MS) {
    this.typed.set(typed);
    this.error.set(null);
    this.asks.next({ words: ready(typed), wait });
  }
}

/** One letter says nothing yet, but one number may: 7. */
const ready = (typed: string) => {
  const words = typed.trim().replace(/\s+/g, ' ');
  return words.length > 1 || /\d/.test(words) ? words : '';
};
