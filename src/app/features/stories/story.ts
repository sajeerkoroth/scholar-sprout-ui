import { ChangeDetectionStrategy, Component, computed, DestroyRef, effect, HostListener, inject, input, numberAttribute, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { Subscription, switchMap } from 'rxjs';
import { MediaUrlPipe, mediaUrl } from '../../core/api/media-url';
import { Passage, PassageService } from '../../core/api/passage.service';
import { GradeBandService } from '../../core/band/grade-band.service';
import { SpeechService } from '../../core/speech/speech.service';
import { StoryPage } from './story-page';

/**
 * Reads one part of a story page by page (docs#179), /story/:code/:part. Part 1 starts with the cover. After the last page come
 * the questions, /play/passage/:passage/:part, which the server opens only when there was time to read.
 */
@Component({
  selector: 'app-story',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [StoryPage, MediaUrlPipe],
  template: `
    <div class="play" [class.wide]="story()">
      @if (story(); as s) {
        <header class="top">
          <button type="button" class="tap stop" (click)="stop()">Stop</button>
          <p class="where" aria-live="polite">{{ where() }}</p>
        </header>
        <main class="body">
          <h1>{{ s.title }}</h1>
          @if (current(); as p) {
            <app-story-page [page]="p" [words]="s.words" />
          } @else {
            <div class="cover">
              <img [src]="s.cover.url | mediaUrl" [alt]="s.cover.alt" />
              <div>
                <p class="ask">{{ coverAsk }}</p>
                <button type="button" class="tap" [disabled]="!speech.available()" (click)="speech.speak(s.title + '. ' + coverAsk)">🔊 Read aloud</button>
              </div>
            </div>
          }
          @if (isLast() && !ready()) {
            <p class="note" role="status">The questions open soon. Read the story once more!</p>
          }
          @if (isLast() || !current()) {
            <p class="credit">{{ s.credit.text }}. Licence: {{ s.credit.licence }}. From: {{ s.credit.sourceUrl }}.
              @if (s.credit.changes) { Changed: {{ s.credit.changes }} }</p>
          }
        </main>
        <footer class="bar">
          @if (index() > first()) {
            <button type="button" class="tap back" (click)="turn(-1)">Back</button>
          }
          @if (isLast() && ready()) {
            <button type="button" class="tap primary" (click)="questions()">Answer the questions</button>
          } @else if (isLast()) {
            <button type="button" class="tap primary" (click)="open(0)">Read again</button>
          } @else {
            <button type="button" class="tap primary" (click)="turn(1)">{{ current() ? 'Next' : 'Start reading' }}</button>
          }
        </footer>
      } @else {
        <main class="body">
          @if (error()) {
            <div class="err" role="alert">
              <p>{{ error() }}</p>
              <button type="button" class="tap primary" (click)="load()">Try again</button>
              <button type="button" class="tap" (click)="stop()">All stories</button>
            </div>
          } @else {
            <p class="wait" role="status">Getting ready…</p>
          }
        </main>
      }
    </div>
  `,
  styleUrls: ['../play/play.scss'],
  styles: `
    .top { justify-content: space-between; }
    .where { margin: 0; color: var(--ss-slate); font-weight: 600; }
    h1 { margin: 0 0 0.75rem; font-size: 1.4rem; color: var(--ss-blue); }
    .cover { display: grid; gap: 1rem; }
    .cover div { display: grid; gap: 0.75rem; justify-items: start; align-content: start; }
    .cover img { display: block; inline-size: 100%; block-size: auto; aspect-ratio: 2 / 1; object-fit: contain; border-radius: var(--ss-radius); }
    .ask { margin: 0; font-size: 1.4rem; font-weight: 700; line-height: 1.35; }
    .bar .back { flex: 0 1 auto; }
    .credit { margin: 1.5rem 0 0; color: var(--ss-slate); font-size: 0.875rem; overflow-wrap: anywhere; }
    @media (min-width: 768px) {
      .wide { max-inline-size: 1100px; inline-size: 100%; }
      .cover { grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr); gap: 1.5rem; }
    }
  `,
})
export class StoryReader {
  private readonly api = inject(PassageService);
  private readonly band = inject(GradeBandService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly speech = inject(SpeechService);
  protected readonly coverAsk = 'Look at the picture. What do you think will happen?';

  /** Route params of /story/:code/:part. */
  readonly code = input.required<string>();
  readonly part = input.required({ transform: numberAttribute });

  protected readonly story = signal<Passage | null>(null);
  protected readonly error = signal<string | null>(null);
  /** The page on screen; -1 is the cover, which only the first part has. */
  protected readonly index = signal(0);
  /** There was time to read, so the server lets the questions start. */
  protected readonly ready = signal(false);

  protected readonly pages = computed(() => this.story()?.parts[this.part() - 1]?.pages ?? []);
  protected readonly current = computed(() => this.pages()[this.index()]);
  protected readonly first = computed(() => (this.part() === 1 ? -1 : 0));
  protected readonly isLast = computed(() => this.index() === this.pages().length - 1);
  protected readonly where = computed(() => {
    const parts = this.story()?.parts.length ?? 1;
    const part = parts > 1 ? `Part ${this.part()} of ${parts}` : '';
    return [part, this.current() ? `Page ${this.index() + 1} of ${this.pages().length}` : ''].filter(Boolean).join(' · ');
  });

  private reading?: Subscription;
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    this.destroyRef.onDestroy(() => {
      clearTimeout(this.timer);
      this.speech.stop();
    });
    effect(() => {
      this.code(); // the router keeps this component when only the story or the part changes
      this.part();
      untracked(() => this.load());
    });
    // The next picture is there when the child turns the page.
    effect(() => {
      const next = this.pages()[this.index() + 1];
      if (next) new Image().src = mediaUrl(next.picture.url);
    });
  }

  /** iOS Safari plays speech only after a first call inside a tap. */
  @HostListener('pointerdown')
  protected unlockSpeech() {
    this.speech.prime();
  }

  protected load() {
    this.error.set(null);
    this.story.set(null);
    this.ready.set(false);
    clearTimeout(this.timer);
    this.speech.stop();
    this.reading?.unsubscribe();
    this.reading = this.band.load().pipe(switchMap(() => this.api.get(this.code())), takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (s) => {
        if (!s.parts[this.part() - 1]) return this.stop();
        this.story.set(s);
        this.open(this.first());
        this.startClock();
      },
      error: (e) => this.error.set(
        e.status === 0 ? 'No connection. Check the internet, then try again.'
          : e.status === 404 ? 'This story is not ready yet. Ask a grown-up.'
            : e.status === 401 || e.status === 403 ? 'Please sign in as a student first.'
              : 'Something went wrong. Please try again.'),
    });
  }

  /** The server keeps the time. If it cannot be told now, the button opens and the server still decides. */
  private startClock() {
    const open = () => this.ready.set(true);
    this.api.open(this.code(), this.part()).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: ({ questionsInSeconds: wait }) => (wait > 0 ? (this.timer = setTimeout(open, wait * 1000)) : open()),
      error: open,
    });
  }

  protected open(index: number) {
    this.speech.stop();
    this.index.set(index);
    window.scrollTo?.({ top: 0 });
  }

  protected turn(by: number) {
    this.open(this.index() + by);
  }

  protected questions() {
    // Back from the questions goes to the stories, not into the last page.
    this.router.navigate(['/play/passage', this.code(), this.part()], { replaceUrl: true });
  }

  protected stop() {
    this.router.navigateByUrl('/stories');
  }
}
