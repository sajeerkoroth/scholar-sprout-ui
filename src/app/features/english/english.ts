import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { catchError, forkJoin, Observable, of, Subscription, timeout } from 'rxjs';
import { BookService } from '../../core/api/book.service';
import { ExamSubjectName } from '../../core/api/exam.service';
import { FamilyService, SkillCatalog } from '../../core/api/family.service';
import { MasteryOverview, MasteryService } from '../../core/api/mastery.service';
import { LessonOverview, MissionService } from '../../core/api/mission.service';
import { PassageOverview, PassageService } from '../../core/api/passage.service';
import { TopicSummary } from '../../core/api/topic.service';
import { bandForGrade, GradeBandService } from '../../core/band/grade-band.service';
import { SpeechService } from '../../core/speech/speech.service';
import { failText } from '../exam/exam-text';
import { nextLessonOf } from '../home/lesson-card';
import { nextStoryOf } from '../home/story-card';
import { STATE_BADGE } from '../skills/state-badge';
import { partToRead, StoryCovers } from '../stories/story-covers';
import { TopicRow } from '../topic/topic-row';

/** The page does not wait longer than this for one of its parts; the others show without it. */
const PART_WAIT_MS = 8000;

/** The parts of the page in order, and the skills in each by the start of their code. */
const PARTS = [
  { key: 'read', title: 'Read', codes: ['E.READ.'] },
  { key: 'sounds', title: 'Sounds and spelling', codes: ['E.PHON.', 'E.SPELL.'] },
  { key: 'grammar', title: 'Grammar', codes: ['E.GRAM.'] },
  { key: 'words', title: 'Words', codes: ['E.VOC.'] },
  { key: 'writing', title: 'Writing', codes: ['E.WRITE.'] },
];

/** What was read; null for a part that did not load. */
interface Loaded {
  catalog: SkillCatalog;
  mastery: MasteryOverview | null;
  lessons: LessonOverview | null;
  stories: PassageOverview | null;
  books: ExamSubjectName[] | null;
}

/**
 * English (docs#209), /english: the one thing to do next, the stories, the topics by kind and the way to the school book.
 * Only topics with a lesson or questions are listed, so none is a dead end; a part with nothing in it is not shown.
 * Topics taught in the child's grade come first, those of earlier grades are under "More".
 */
@Component({
  selector: 'app-english',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, StoryCovers, TopicRow],
  template: `
    <main class="card">
      <a class="back" routerLink="/">‹ Home</a>
      <h1>English</h1>
      @if (loaded(); as all) {
        @if (next(); as n) {
          <section class="soft next" aria-labelledby="next-title">
            <div class="head">
              <h2 id="next-title">Next for you</h2>
              @if (band.isJunior()) {
                <button type="button" class="tap" [disabled]="!speech.available()" (click)="speech.speak('Next for you. ' + n.label + '. ' + n.title)"
                        aria-label="Read Next for you aloud">🔊</button>
              }
            </div>
            <a class="start" [routerLink]="n.link"><span>{{ n.label }}: {{ n.title }}</span></a>
          </section>
        }
        @for (p of parts(); track p.key) {
          <section [attr.aria-labelledby]="p.key + '-title'">
            <div class="head">
              <h2 [id]="p.key + '-title'">{{ p.title }}</h2>
              @if (band.isJunior()) {
                <button type="button" class="tap" [disabled]="!speech.available()" (click)="speech.speak(p.aloud)"
                        [attr.aria-label]="'Read ' + p.title + ' aloud'">🔊</button>
              }
            </div>
            @if (p.stories; as s) {
              <app-story-covers [stories]="s" />
            }
            @if (p.own.length) {
              <ul>
                @for (t of p.own; track t.skillCode) { <li><app-topic-row [topic]="t" /></li> }
              </ul>
            }
            @if (p.easier.length) {
              <details [open]="!p.own.length && !p.stories">
                <summary>More</summary>
                <ul>
                  @for (t of p.easier; track t.skillCode) { <li><app-topic-row [topic]="t" /></li> }
                </ul>
              </details>
            }
          </section>
        }
        @if (hasBook()) {
          <section aria-labelledby="book-title">
            <div class="head">
              <h2 id="book-title">My English book</h2>
              @if (band.isJunior()) {
                <button type="button" class="tap" [disabled]="!speech.available()" (click)="speech.speak('My English book')"
                        aria-label="Read My English book aloud">🔊</button>
              }
            </div>
            <a class="button secondary" routerLink="/my-book/english">Open my book</a>
          </section>
        }
        @if (incomplete()) {
          <p class="error" role="alert">Some of this page did not load.</p>
          <button type="button" (click)="load()">Try again</button>
        } @else if (!parts().length && !hasBook()) {
          <p>Nothing here yet. Come back soon!</p>
        }
        @if (all.stories?.passages?.length) {
          <a class="back" routerLink="/credits">Who made the pictures?</a>
        }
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
    main { inline-size: min(56rem, 100%); }
    section { display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.75rem; margin-block: 1rem 1.5rem; }
    .next { background: var(--ss-blue-soft); border-color: var(--ss-line-white); }
    .head { display: flex; align-items: center; justify-content: space-between; gap: 0.75rem; }
    .button { min-block-size: var(--ss-tap); }
    ul { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(18rem, 100%), 1fr)); gap: 0.5rem; margin: 0; padding: 0; list-style: none; }
    li { display: grid; }
    summary { display: list-item; align-content: center; box-sizing: border-box; min-block-size: var(--ss-tap); padding-inline: 0.5rem;
      color: var(--ss-blue); font-weight: 700; cursor: pointer; touch-action: manipulation; }
    main > button { min-block-size: var(--ss-tap); margin-block-start: 0.75rem; }
  `,
})
export class English {
  private readonly family = inject(FamilyService);
  private readonly masteryApi = inject(MasteryService);
  private readonly missionApi = inject(MissionService);
  private readonly passageApi = inject(PassageService);
  private readonly bookApi = inject(BookService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly band = inject(GradeBandService);
  protected readonly speech = inject(SpeechService);

  private reading?: Subscription;
  protected readonly loaded = signal<Loaded | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly hasBook = computed(() => !!this.loaded()?.books?.includes('ENGLISH'));
  protected readonly incomplete = computed(() => {
    const all = this.loaded();
    return !!all && [all.mastery, all.lessons, all.stories, all.books].includes(null);
  });

  protected readonly parts = computed(() => {
    const all = this.loaded();
    if (!all) return [];
    const withLesson = new Set(all.lessons?.topics.map((t) => t.skillCode));
    const known = new Map(all.mastery?.skills.map((m) => [m.skillCode, m]));
    const topics = all.catalog.skills.flatMap((skill) => {
      const m = known.get(skill.code);
      if (!withLesson.has(skill.code) && (!m || m.playable === false)) return [];
      const topic: TopicSummary = { skillCode: skill.code, title: skill.title, ready: true, mastery: m?.mastery ?? 0, state: m?.state ?? 'NEW' };
      return [{ topic, own: (skill.gradeTo ?? skill.grade) >= all.catalog.grade }];
    });
    return PARTS.map(({ key, title, codes }) => {
      const mine = topics.filter((t) => codes.some((c) => t.topic.skillCode.startsWith(c)));
      const own = mine.filter((t) => t.own).map((t) => t.topic);
      const easier = mine.filter((t) => !t.own).map((t) => t.topic);
      const stories = key === 'read' && all.stories?.passages.length ? all.stories : null;
      const names = [...(stories?.passages ?? []), ...(own.length || stories ? own : easier)].map((t) => `${t.title}.`);
      return { key, title, stories, own, easier, aloud: [`${title}.`, ...names].join(' ') };
    }).filter((p) => p.stories || p.own.length || p.easier.length);
  });

  /** The next lesson, else the next story (the API names both), else the topic that has waited longest for its review. */
  protected readonly next = computed(() => {
    const all = this.loaded();
    if (!all) return null;
    const lesson = all.lessons && nextLessonOf(all.lessons);
    if (lesson) return { label: 'Learn', title: lesson.title, link: ['/mission', lesson.code] };
    const story = all.stories && nextStoryOf(all.stories);
    if (story) return { label: 'Read', title: story.title, link: ['/story', story.code, partToRead(story)] };
    const shown = new Map(this.parts().flatMap((p) => [...p.own, ...p.easier]).map((t) => [t.skillCode, t.title]));
    const due = all.mastery?.skills
      .filter((m) => m.playable !== false && STATE_BADGE[m.state] && shown.has(m.skillCode))
      .sort((a, b) => (a.nextReviewAt ?? '').localeCompare(b.nextReviewAt ?? ''))[0];
    return due ? { label: 'Practise', title: shown.get(due.skillCode)!, link: ['/topic', due.skillCode] } : null;
  });

  constructor() {
    this.destroyRef.onDestroy(() => this.speech.stop());
    this.load();
  }

  protected load() {
    this.error.set(null);
    this.loaded.set(null);
    this.reading?.unsubscribe();
    const part = <T>(read: Observable<T>) => read.pipe(timeout(PART_WAIT_MS), catchError(() => of(null)));
    this.reading = forkJoin({
      catalog: this.family.getMySkills(),
      mastery: part(this.masteryApi.getMyMastery()),
      lessons: part(this.missionApi.lessons('ENGLISH')),
      stories: part(this.passageApi.getMine()),
      books: part(this.bookApi.mySubjects()),
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (all) => {
        this.band.set(bandForGrade(all.catalog.grade));
        this.loaded.set(all);
      },
      error: (e) => {
        if ([401, 403, 404].includes(e.status)) this.router.navigateByUrl('/');
        else this.error.set(failText(e.status));
      },
    });
  }
}
