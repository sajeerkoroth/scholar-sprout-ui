import { ChangeDetectionStrategy, Component, computed, DestroyRef, effect, inject, input, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { Subscription, switchMap } from 'rxjs';
import { LessonOverview, MissionService } from '../../core/api/mission.service';
import { GradeBandService } from '../../core/band/grade-band.service';
import { SpeechService } from '../../core/speech/speech.service';
import { SUBJECT_LABEL, subjectOfPath } from '../../core/subjects';
import { failText } from '../exam/exam-text';
import { FindLink } from '../topic/find-link';
import { MissionPath } from '../mission/mission-path';

/**
 * A subject's lessons by topic (docs#181), /lessons/:subject: they need no school book. Which lessons a child gets, their
 * order and the next one are the API's. Junior can hear each topic with its lessons.
 */
@Component({
  selector: 'app-lessons',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, FindLink, MissionPath],
  template: `
    <main class="card">
      @if (name() === 'ENGLISH') {
        <a class="back" routerLink="/english">‹ English</a>
      } @else {
        <a class="back" routerLink="/">‹ Home</a>
      }
      @if (overview(); as o) {
        <h1>{{ label() }} lessons</h1>
        <app-find-link [subject]="name()" />
        @for (t of o.topics; track t.skillCode) {
          <section class="soft">
            <app-mission-path [missions]="t.lessons" [heading]="t.title" [nextCode]="o.next ?? null" />
            @if (band.isJunior()) {
              <button type="button" class="aloud" [disabled]="!speech.available()" (click)="speech.speak(aloud(t))"
                      [attr.aria-label]="'Read ' + t.title + ' aloud'">🔊 Read aloud</button>
            }
          </section>
        } @empty {
          <p>No lessons yet. Come back soon!</p>
        }
        <a class="back" routerLink="/credits">Who made the pictures?</a>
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
    h1, app-find-link { margin-block-end: 1rem; }
    .soft { margin-block-end: 1rem; }
    button { min-height: var(--ss-tap); margin-top: 0.75rem; }
  `,
})
export class Lessons {
  private readonly api = inject(MissionService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly band = inject(GradeBandService);
  protected readonly speech = inject(SpeechService);

  /** Route param of /lessons/:subject. */
  readonly subject = input.required<string>();

  private reading?: Subscription;
  protected readonly overview = signal<LessonOverview | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly name = computed(() => subjectOfPath(this.subject()));
  protected readonly label = computed(() => {
    const subject = this.name();
    return subject ? SUBJECT_LABEL[subject] : '';
  });

  constructor() {
    this.destroyRef.onDestroy(() => this.speech.stop());
    effect(() => {
      this.subject(); // the router keeps this component when only the subject changes
      untracked(() => this.load());
    });
  }

  protected load() {
    this.error.set(null);
    this.overview.set(null);
    this.reading?.unsubscribe(); // a late answer about another subject is dropped
    const subject = subjectOfPath(this.subject());
    if (!subject) {
      this.router.navigateByUrl('/');
      return;
    }
    this.reading = this.band.load().pipe(switchMap(() => this.api.lessons(subject)), takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (o) => this.overview.set(o),
      error: (e) => {
        if ([401, 403, 404].includes(e.status)) this.router.navigateByUrl('/');
        else this.error.set(failText(e.status));
      },
    });
  }

  protected aloud(topic: LessonOverview['topics'][number]) {
    return `${topic.title}. ${topic.lessons.map((l) => `Lesson ${l.number}. ${l.title}.${l.done ? ' Done.' : ''}`).join(' ')}`;
  }
}
