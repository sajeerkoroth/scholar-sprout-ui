import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, DestroyRef, effect, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { OidcSecurityService } from 'angular-auth-oidc-client';
import { catchError, forkJoin, map, of, switchMap, timeout } from 'rxjs';
import { BookProgress, BookService } from '../../core/api/book.service';
import { ContentService, ItemPreview, ItemSummary } from '../../core/api/content.service';
import { ExamOverview, ExamService } from '../../core/api/exam.service';
import { ChildSummary, FamilyService, SkillCatalog } from '../../core/api/family.service';
import { MasteryOverview, MasteryService, PowerUp } from '../../core/api/mastery.service';
import { Me, MeService } from '../../core/api/me.service';
import { MissionOverview, MissionService, SubjectLessons } from '../../core/api/mission.service';
import { PassageOverview, PassageService } from '../../core/api/passage.service';
import { PlacementService } from '../../core/api/placement.service';
import { bandForGrade, GradeBandService } from '../../core/band/grade-band.service';
import { ChapterList } from '../exam/chapter-list';
import { SUBJECT_LABEL } from '../../core/subjects';
import { examToday, whenLabel } from '../exam/exam-text';
import { PointsBar } from '../points-bar/points-bar';
import { ItemPreviewView } from '../items/item-preview';
import { DiagramSamples } from '../items/diagram-samples';
import { ReviewList } from '../review/review-list';
import { SpeechService } from '../../core/speech/speech.service';
import { FindLink } from '../topic/find-link';
import { LessonCard, nextLessonOf } from './lesson-card';
import { nextStoryOf, StoryCard } from './story-card';
import { currentChapterOf, SubjectCard } from './subject-card';
import { ParentHome } from './parent-home';
import { MyReward, RewardService } from '../../core/api/reward.service';
import { RewardCard } from '../reward/reward-card';

/** Today's practice does not wait longer than this for the missions; the books have a limit of their own. */
const EXTRAS_WAIT_MS = 4000;

/**
 * Home (S4 Today): after sign-in, a child sees the points bar, the Daily Mix card, a "To review" group (docs#54:
 * Due and Rusty skills, then the open Power-up); all their skills are on /topics, linked from here for Junior and from
 * the menu for Explorer (docs#142); while exam mode is on, the exam quest with a countdown
 * and chapter stars takes the place of the Daily Mix and its Power-up (docs#66), with Start, Keep going or a
 * done-for-today message as the API says (docs#103), and "Learn first" above it with the next chapter mission until
 * one is done that day (docs#107); a child whose placement is not done goes to /placement first
 * (docs#38);
 * above it, a waiting Proof Round or last week's reward (docs#159, docs#160);
 * below that, the way to the topic search (docs#190) and "My subjects" has a card for each school book, which opens its current chapter (docs#144, #171), and for the topic
 * lessons of a subject (docs#181), and for the reading stories (docs#179), and in exam mode
 * the exam chapters; from 1024px "To review" (Explorer) or both (Junior) sit at the side, and Junior has Read aloud;
 * a parent sees one of their children at a time (`ParentHome`);
 * an admin picks an item of the active content pack to preview it.
 */
@Component({
  selector: 'app-home',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ParentHome, ItemPreviewView, DiagramSamples, PointsBar, RouterLink, NgTemplateOutlet, ChapterList, SubjectCard, LessonCard, StoryCard, ReviewList, FindLink, RewardCard],
  templateUrl: './home.html',
  styleUrl: './home.scss',
  host: { '(document:visibilitychange)': 'refreshDoneQuest()' },
})
export class Home {
  private readonly oidc = inject(OidcSecurityService);
  private readonly meService = inject(MeService);
  private readonly family = inject(FamilyService);
  private readonly content = inject(ContentService);
  protected readonly band = inject(GradeBandService);
  protected readonly speech = inject(SpeechService);
  private readonly placement = inject(PlacementService);
  private readonly masteryApi = inject(MasteryService);
  private readonly examApi = inject(ExamService);
  private readonly missionApi = inject(MissionService);
  private readonly passageApi = inject(PassageService);
  private readonly bookApi = inject(BookService);
  private readonly rewardApi = inject(RewardService);
  private readonly router = inject(Router);

  protected readonly isAuthenticated = toSignal(
    this.oidc.isAuthenticated$.pipe(map((r) => r.isAuthenticated)),
    { initialValue: false },
  );
  protected readonly me = signal<Me | null>(null);
  protected readonly catalog = signal<SkillCatalog | null>(null);
  protected readonly children = signal<ChildSummary[] | null>(null);
  protected readonly items = signal<ItemSummary[] | null>(null);
  protected readonly preview = signal<ItemPreview | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly loading = signal(false);
  protected readonly isStudent = signal(false);
  protected readonly isParent = signal(false);
  protected readonly mastery = signal<MasteryOverview | null>(null);
  /** The open Power-up (CHECKING or ACTIVE); the API sends at most one. */
  protected readonly powerUp = signal<PowerUp | null>(null);

  /** The child's exam mode and seasons; null until read, so Home never offers a paused Daily Mix. */
  protected readonly exams = signal<ExamOverview | null>(null);
  protected readonly examsFailed = signal(false);
  /** The Power-up is part of the Daily Mix, so it shows only where the Mix does: not in exam mode (docs#66). */
  protected readonly shownPowerUp = computed(() => (this.exams()?.examMode === false ? this.powerUp() : null));
  /** The active season's exams still to come, by date. */
  protected readonly comingExams = computed(() => {
    const today = examToday();
    return (this.exams()?.seasons.find((s) => s.status === 'ACTIVE')?.subjects ?? []).filter((s) => s.examDate >= today);
  });
  /** The child's school books, one per subject at most. One that cannot be read is left out, as if not set. */
  protected readonly books = signal<BookProgress[]>([]);
  /** Topic lessons by subject (docs#181), left out when they cannot be read. */
  protected readonly lessons = signal<SubjectLessons[]>([]);
  /** The waiting Proof Round or last week's reward (docs#159, docs#160), left out when it cannot be read. */
  protected readonly reward = signal<MyReward | null>(null);
  /** The reading stories (docs#179); null when there are none or they cannot be read. */
  protected readonly stories = signal<PassageOverview | null>(null);
  /** What Read aloud says for "My subjects" and for the exam quest. */
  protected readonly subjectsAloud = computed(() => {
    return ['My subjects.', ...this.books().map((b) => {
      const c = currentChapterOf(b);
      const chapter = c ? `Chapter ${c.number}. ${c.title}.` : 'Which chapter is your class on?';
      return `${SUBJECT_LABEL[b.subject]}, ${b.book}. ${chapter}`;
    }), ...this.lessons().map((l) => {
      const next = nextLessonOf(l);
      return `${SUBJECT_LABEL[l.subject]} lessons. ${next ? `Next: ${next.title}.` : 'All done.'}`;
    }), ...[this.stories()].flatMap((o) => (o ? `Stories. ${nextStoryOf(o) ? `Next: ${nextStoryOf(o)?.title}.` : 'All done.'}` : []))].join(' ');
  });
  protected readonly questAloud = computed(() => [
    'Exam quest.',
    ...this.comingExams().map((s) => `${SUBJECT_LABEL[s.subject]} ${whenLabel(s.examDate)}.`),
    ...(this.exams()?.questToday === 'DONE' ? ["Today's quest is done. Come back tomorrow!"] : []),
  ].join(' '));
  /** Chapter missions, read in exam mode only; null when there are none to offer or they cannot be read. */
  private readonly missions = signal<MissionOverview | null>(null);
  /** "Learn first": the mission the API says is next, until one is done today. */
  protected readonly nextMission = computed(() => {
    const o = this.missions();
    if (!o?.next || o.doneToday) return null;
    return o.chapters.flatMap((c) => c.missions).find((m) => m.code === o.next) ?? null;
  });
  protected readonly subjectLabel = SUBJECT_LABEL;
  protected readonly whenLabel = whenLabel;

  /** Load once per sign-in; a failed load shows an error instead of retrying in a loop. */
  private started = false;

  constructor() {
    inject(DestroyRef).onDestroy(() => this.speech.stop());
    effect(() => {
      if (this.isAuthenticated() && !this.started) {
        this.started = true;
        this.load();
      }
    });
  }

  login() {
    this.oidc.authorize();
  }

  load() {
    this.loading.set(true);
    this.error.set(null);
    this.meService.getMe().subscribe({
      next: (me) => {
        this.me.set(me);
        if (me.roles.includes('STUDENT')) {
          this.isStudent.set(true);
          this.family.getMySkills().subscribe({
            next: (c) => {
              this.band.set(bandForGrade(c.grade));
              this.checkPlacement(() =>
                this.done(() => {
                  this.catalog.set(c);
                  this.loadExams();
                  this.loadProgress();
                }),
              );
            },
            error: (e) => this.fail(e, 'Your profile is not set up yet. Ask a grown-up.'),
          });
        } else if (me.roles.includes('PARENT')) {
          this.isParent.set(true);
          this.family.listMyChildren().subscribe({
            next: (kids) => this.done(() => this.children.set(kids)),
            error: (e) => this.fail(e),
          });
        } else if (me.roles.includes('ADMIN')) {
          this.content.listItems().subscribe({
            next: (items) => this.done(() => this.items.set(items)),
            error: (e) => this.fail(e),
          });
        } else {
          this.loading.set(false);
        }
      },
      error: (e) => this.fail(e),
    });
  }

  /** Placement comes first while any subject is not DONE; if it cannot be read, Home still opens. */
  private checkPlacement(then: () => void) {
    this.placement.getMine().subscribe({
      next: (o) => (o.subjects.some((s) => s.status !== 'DONE') ? this.router.navigateByUrl('/placement') : then()),
      error: () => then(),
    });
  }

  protected loadExams() {
    this.examsFailed.set(false);
    // All are shown together, so "Learn first" or the Proof Round never pushes the quest's button down under a finger.
    forkJoin({ exams: this.examApi.getMine(), books: this.readBooks(), lessons: this.readLessons(), stories: this.readStories(), reward: this.readReward() }).pipe(switchMap((read) =>
      (read.exams.examMode ? this.readMissions() : of(null)).pipe(
        map((missions) => ({ ...read, missions })),
      ))).subscribe({
      next: ({ exams, books, lessons, stories, reward, missions }) => {
        this.reward.set(reward);
        this.books.set(books);
        this.lessons.set(lessons);
        this.stories.set(stories);
        this.missions.set(missions);
        this.exams.set(exams);
      },
      error: () => {
        const shown = this.exams();
        if (shown && shown.questToday !== 'DONE') return; // a failed refresh keeps a quest that can still be played
        this.exams.set(null); // yesterday's "done" must not stay: Home offers Try again
        this.examsFailed.set(true);
      },
    });
  }

  /** Missions are an extra on Home: when they cannot be read, the quest shows without them. */
  private readMissions() {
    return this.missionApi.getMine().pipe(timeout(EXTRAS_WAIT_MS), catchError(() => of(null)));
  }

  private readLessons() {
    return this.missionApi.allLessons().pipe(timeout(EXTRAS_WAIT_MS), catchError(() => of([])));
  }

  private readReward() {
    return this.rewardApi.mine().pipe(timeout(EXTRAS_WAIT_MS), catchError(() => of(null)));
  }

  private readStories() {
    return this.passageApi.getMine().pipe(map((o) => (o.passages.length ? o : null)), timeout(EXTRAS_WAIT_MS), catchError(() => of(null)));
  }

  /** So are the books: without them the child sees Home as it was before book mode. */
  private readBooks() {
    return this.bookApi.allMine().pipe(map((mine) => mine.books), catchError(() => of([])));
  }

  /** An installed app can stay open overnight: back on screen, "done for today" (quest or mission) is read again. */
  protected refreshDoneQuest() {
    const doneToday = this.exams()?.questToday === 'DONE' || this.missions()?.doneToday;
    if (document.visibilityState === 'visible' && doneToday) this.loadExams();
  }

  /** Mastery states and Power-ups are extras on Home: a failed read hides them and leaves the rest. */
  private loadProgress() {
    this.masteryApi.getMyMastery().subscribe({ next: (m) => this.mastery.set(m), error: () => {} });
    this.masteryApi.getMyPowerUps().subscribe({
      next: (o) => this.powerUp.set(o.powerUps.find((p) => p.status !== 'DONE') ?? null),
      error: () => {},
    });
  }

  showItem(item: ItemSummary) {
    this.preview.set(null);
    this.loading.set(true);
    this.content.getItemPreview(item.id).subscribe({
      next: (p) => this.done(() => this.preview.set(p)),
      error: (e) => this.fail(e),
    });
  }

  protected gradeLabel(grade: number) {
    return grade === 0 ? 'KG' : `Grade ${grade}`;
  }

  private done(apply: () => void) {
    apply();
    this.loading.set(false);
  }

  private fail(e: { status?: number }, notFound?: string) {
    this.error.set(
      e.status === 404 && notFound ? notFound : `The API answered ${e.status || 'nothing'}. Is it running on port 8080?`,
    );
    this.loading.set(false);
  }
}
