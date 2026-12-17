import { ChangeDetectionStrategy, Component, effect, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { OidcSecurityService } from 'angular-auth-oidc-client';
import { map } from 'rxjs';
import { ContentService, ItemPreview, ItemSummary } from '../../core/api/content.service';
import { ChildSummary, FamilyService, SkillCatalog } from '../../core/api/family.service';
import { Me, MeService } from '../../core/api/me.service';
import { bandForGrade, GradeBandService } from '../../core/band/grade-band.service';
import { PointsBar } from '../points-bar/points-bar';
import { ItemPreviewView } from '../items/item-preview';
import { SkillList } from '../skills/skill-list';

/**
 * Home (S4 Today): after sign-in, a child sees the points bar, the Daily Mix card and their skills
 * (their grade and below);
 * a parent picks one of their children to see that child's skills;
 * an admin picks an item of the active content pack to preview it.
 */
@Component({
  selector: 'app-home',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [SkillList, ItemPreviewView, PointsBar, RouterLink],
  templateUrl: './home.html',
  styleUrl: './home.scss',
})
export class Home {
  private readonly oidc = inject(OidcSecurityService);
  private readonly meService = inject(MeService);
  private readonly family = inject(FamilyService);
  private readonly content = inject(ContentService);
  private readonly band = inject(GradeBandService);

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
            next: (c) =>
              this.done(() => {
                this.catalog.set(c);
                this.band.set(bandForGrade(c.grade));
              }),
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
