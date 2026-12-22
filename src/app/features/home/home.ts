import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { OidcSecurityService } from 'angular-auth-oidc-client';
import { map } from 'rxjs';
import { ContentService, ItemPreview, ItemSummary } from '../../core/api/content.service';
import { ExamOverview, ExamService } from '../../core/api/exam.service';
import { ChildSummary, FamilyService, SkillCatalog } from '../../core/api/family.service';
import { MasteryOverview, MasteryService, PowerUp } from '../../core/api/mastery.service';
import { Me, MeService } from '../../core/api/me.service';
import { PlacementService } from '../../core/api/placement.service';
import { bandForGrade, GradeBandService } from '../../core/band/grade-band.service';
import { ChapterStars } from '../exam/chapter-stars';
import { examToday, SUBJECT_LABEL, whenLabel } from '../exam/exam-text';
import { PointsBar } from '../points-bar/points-bar';
import { ItemPreviewView } from '../items/item-preview';
import { DiagramSamples } from '../items/diagram-samples';
import { ReviewList } from '../review/review-list';
import { SkillList } from '../skills/skill-list';

/**
 * Home (S4 Today): after sign-in, a child sees the points bar, the Daily Mix card, a "To review" group (docs#54:
 * Due and Rusty skills, then the open Power-up) and their skills (their grade and below) with Due and Rusty
 * badges; while exam mode is on, the exam quest with a countdown
 * and chapter stars takes the place of the Daily Mix and its Power-up (docs#66), with Start, Keep going or a
 * done-for-today message as the API says (docs#103); a child whose placement is not done goes to /placement first
 * (docs#38);
 * a parent picks one of their children to see that child's skills and open their exam prep (docs#65);
 * an admin picks an item of the active content pack to preview it.
 */
@Component({
  selector: 'app-home',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [SkillList, ItemPreviewView, DiagramSamples, PointsBar, RouterLink, ChapterStars, ReviewList],
  templateUrl: './home.html',
  styleUrl: './home.scss',
  host: { '(document:visibilitychange)': 'refreshDoneQuest()' },
})
export class Home {
  private readonly oidc = inject(OidcSecurityService);
  private readonly meService = inject(MeService);
  private readonly family = inject(FamilyService);
  private readonly content = inject(ContentService);
  private readonly band = inject(GradeBandService);
  private readonly placement = inject(PlacementService);
  private readonly masteryApi = inject(MasteryService);
  private readonly examApi = inject(ExamService);
  private readonly router = inject(Router);

  protected readonly isAuthenticated = toSignal(
    this.oidc.isAuthenticated$.pipe(map((r) => r.isAuthenticated)),
    { initialValue: false },
  );
  protected readonly me = signal<Me | null>(null);
  protected readonly catalog = signal<SkillCatalog | null>(null);
  protected readonly children = signal<ChildSummary[] | null>(null);
  protected readonly selectedChild = signal<string | null>(null);
  protected readonly items = signal<ItemSummary[] | null>(null);
  protected readonly preview = signal<ItemPreview | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly loading = signal(false);
  protected readonly isStudent = signal(false);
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
  protected readonly subjectLabel = SUBJECT_LABEL;
  protected readonly whenLabel = whenLabel;

  /** Load once per sign-in; a failed load shows an error instead of retrying in a loop. */
  private started = false;

  constructor() {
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

  logout() {
    this.oidc.logoff().subscribe();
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
    this.examApi.getMine().subscribe({
      next: (o) => this.exams.set(o),
      error: () => {
        this.exams.set(null); // yesterday's "done" must not stay: Home offers Try again
        this.examsFailed.set(true);
      },
    });
  }

  /** An installed app can stay open overnight: back on screen, "done for today" is read again. */
  protected refreshDoneQuest() {
    if (document.visibilityState === 'visible' && this.exams()?.questToday === 'DONE') this.loadExams();
  }

  /** Mastery states and Power-ups are extras on Home: a failed read hides them and leaves the rest. */
  private loadProgress() {
    this.masteryApi.getMyMastery().subscribe({ next: (m) => this.mastery.set(m), error: () => {} });
    this.masteryApi.getMyPowerUps().subscribe({
      next: (o) => this.powerUp.set(o.powerUps.find((p) => p.status !== 'DONE') ?? null),
      error: () => {},
    });
  }

  showChild(child: ChildSummary) {
    this.selectedChild.set(child.id);
    this.catalog.set(null);
    this.loading.set(true);
    this.family.getChildSkills(child.id).subscribe({
      next: (c) => this.done(() => this.catalog.set(c)),
      error: (e) => this.fail(e),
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
