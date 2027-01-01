import { ChangeDetectionStrategy, Component, computed, DestroyRef, effect, inject, input, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { Subscription, switchMap } from 'rxjs';
import { MasteryState } from '../../core/api/mastery.service';
import { Topic, TopicService } from '../../core/api/topic.service';
import { GradeBandService } from '../../core/band/grade-band.service';
import { MenuService } from '../../core/menu/menu.service';
import { SpeechService } from '../../core/speech/speech.service';
import { subjectPath } from '../../core/subjects';
import { failText } from '../exam/exam-text';
import { MissionPath } from '../mission/mission-path';
import { TopicRow } from './topic-row';

const STATE_TEXT: Record<MasteryState, string> = {
  NEW: 'Not started yet',
  LEARNING: 'Learning',
  MASTERED: '🏅 Mastered',
  DUE: 'Time to practise again',
  RUSTY: 'A little rusty',
  RELEARNING: 'A little rusty',
};

/**
 * One topic (docs#190), /topic/:code: how well the child knows it, the one thing to do next, its lessons and easier topics
 * to try first. The API says what is next, how well it is known and when to come back; nothing is locked.
 */
@Component({
  selector: 'app-topic-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, MissionPath, TopicRow],
  template: `
    <main class="card">
      @if (topic(); as t) {
        @if (t.subject === 'ENGLISH' && !q()) {
          <a class="back" routerLink="/english">‹ English</a>
        } @else {
          <a class="back" [routerLink]="['/find', path(t.subject)]" [queryParams]="{ q: q() || null }">‹ Find a topic</a>
        }
        <h1>{{ t.title }}</h1>
        @if (t.ready) {
          @if (t.canPractise) {
            <div class="known">
              <p><strong>{{ stateText[t.state] }}</strong></p>
              <div class="meter" role="progressbar" aria-label="How well you know it" [attr.aria-valuenow]="t.mastery"
                   aria-valuemin="0" aria-valuemax="100"><span [style.width.%]="t.mastery"></span></div>
            </div>
          }
          <section class="soft next" aria-labelledby="next-title">
            <h2 id="next-title">{{ advice() }}</h2>
            @if (t.next === 'LESSON' && lesson(); as l) {
              <a class="start" [routerLink]="['/mission', l.code]">Learn</a>
            }
            @if (t.canPractise) {
              <a [class]="t.next === 'PRACTISE' ? 'start' : 'button secondary'" [routerLink]="['/play/skill', t.skillCode]"
                 [queryParams]="{ topic: true, q: q() || null }">{{ t.next === 'DONE' || t.next === 'COME_BACK' ? 'Practise again' : 'Practise' }}</a>
            }
            @if (band.isJunior()) {
              <button type="button" class="tap" [disabled]="!speech.available()" (click)="speech.speak(t.title + '. ' + advice())">🔊 Read aloud</button>
            }
          </section>
          @if (t.lessons.length) {
            <section><app-mission-path [missions]="t.lessons" heading="Lessons" /></section>
          }
          @if (t.tryFirst.length) {
            <section aria-labelledby="first-title">
              <h2 id="first-title">Too hard? Try {{ t.tryFirst.length === 1 ? 'this' : 'one of these' }} first</h2>
              <ul>
                @for (e of t.tryFirst; track e.skillCode) {
                  <li><app-topic-row [topic]="e" [q]="q()" /></li>
                }
              </ul>
            </section>
          }
        } @else {
          <p>This topic is coming soon. Try another one!</p>
        }
      } @else if (error()) {
        <a class="back" routerLink="/">‹ Home</a>
        <p class="error" role="alert">{{ error() }}</p>
        <button type="button" (click)="load()">Try again</button>
      } @else {
        <p class="muted" role="status">Loading…</p>
      }
    </main>
  `,
  styleUrl: '../book/book.scss',
  styles: `
    section, .known { margin-block-start: 1.25rem; }
    .meter { block-size: 1rem; margin-block-start: 0.5rem; border-radius: 999px; background: var(--ss-line); overflow: hidden; }
    .meter span { display: block; block-size: 100%; border-radius: 999px; background: var(--ss-green); }
    .next { display: grid; gap: 0.75rem; background: var(--ss-blue-soft); border-color: var(--ss-line-white); }
    .next a:not(.start) { min-block-size: var(--ss-tap); }
    ul { list-style: none; margin: 0.5rem 0 0; padding: 0; display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.5rem; }
    main > button { min-height: var(--ss-tap); margin-top: 0.75rem; }
  `,
})
export class TopicPage {
  private readonly api = inject(TopicService);
  private readonly router = inject(Router);
  private readonly menu = inject(MenuService);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly band = inject(GradeBandService);
  protected readonly speech = inject(SpeechService);

  /** Route param of /topic/:code. */
  readonly code = input.required<string>();
  /** What was searched, for the way back. */
  readonly q = input<string>();

  private reading?: Subscription;
  protected readonly topic = signal<Topic | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly stateText = STATE_TEXT;
  protected readonly path = subjectPath;
  protected readonly lesson = computed(() => this.topic()?.lessons.find((l) => !l.done));
  protected readonly advice = computed(() => {
    const t = this.topic();
    switch (t?.next) {
      case 'LESSON': return 'Start with a lesson';
      case 'PRACTISE': return t.state === 'NEW' ? 'Practise to start' : 'Practise to get better';
      case 'COME_BACK': return `Great! Come back ${comeBack(t.nextReviewAt)} to master it`;
      case 'DONE': return t.canPractise ? 'You have mastered this topic!' : 'You did all the lessons!';
      default: return '';
    }
  });

  constructor() {
    this.destroyRef.onDestroy(() => this.speech.stop());
    effect(() => {
      this.code(); // the router keeps this component when only the code changes
      untracked(() => this.load());
    });
  }

  protected load() {
    this.speech.stop();
    this.error.set(null);
    this.topic.set(null);
    this.reading?.unsubscribe(); // a late answer about another topic is dropped
    this.reading = this.band.load().pipe(switchMap(() => this.api.get(this.code())), takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (t) => {
        this.topic.set(t);
        this.menu.subject.set(t.subject);
        window.scrollTo?.({ top: 0 }); // from an easier topic at the end of the page
      },
      error: (e) => {
        if ([401, 403, 404].includes(e.status)) this.router.navigateByUrl('/');
        else this.error.set(failText(e.status));
      },
    });
  }
}

/** The day of the next review in the child's words: "later today", "tomorrow", "on Saturday", "on 9 March". */
export function comeBack(at: string | undefined, now = new Date()): string {
  if (!at) return 'soon';
  const day = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const date = new Date(at);
  const days = Math.round((day(date) - day(now)) / 86_400_000);
  if (days <= 0) return 'later today';
  if (days === 1) return 'tomorrow';
  return `on ${date.toLocaleDateString('en-GB', days < 7 ? { weekday: 'long' } : { day: 'numeric', month: 'long' })}`;
}
