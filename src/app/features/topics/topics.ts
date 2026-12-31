import { ChangeDetectionStrategy, Component, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { FamilyService, SkillCatalog } from '../../core/api/family.service';
import { MasteryOverview, MasteryService } from '../../core/api/mastery.service';
import { bandForGrade, GradeBandService } from '../../core/band/grade-band.service';
import { failText } from '../exam/exam-text';
import { FindLink } from '../topic/find-link';
import { SkillList } from '../skills/skill-list';

/** All topics (docs#142): every skill of the child's grade and below, with Due and Rusty badges. Each opens its page (docs#190). */
@Component({
  selector: 'app-topics',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, FindLink, SkillList],
  template: `
    <main class="card">
      <a class="back" routerLink="/">‹ Home</a>
      <h1>All topics</h1>
      <app-find-link />
      @if (catalog(); as c) {
        <app-skill-list [catalog]="c" [mastery]="mastery()" [links]="true" />
      } @else if (error()) {
        <p class="error" role="alert">{{ error() }}</p>
        <button type="button" (click)="load()">Try again</button>
      } @else {
        <p class="muted" role="status">Loading…</p>
      }
    </main>
  `,
  styleUrl: './topics.scss',
})
export class Topics implements OnInit {
  private readonly family = inject(FamilyService);
  private readonly masteryApi = inject(MasteryService);
  private readonly band = inject(GradeBandService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly catalog = signal<SkillCatalog | null>(null);
  /** An extra: without it the list shows with no badges. */
  protected readonly mastery = signal<MasteryOverview | null>(null);
  protected readonly error = signal<string | null>(null);

  ngOnInit() {
    this.load();
  }

  protected load() {
    this.error.set(null);
    this.family.getMySkills().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (c) => {
        this.band.set(bandForGrade(c.grade));
        this.catalog.set(c);
        this.masteryApi.getMyMastery().pipe(takeUntilDestroyed(this.destroyRef))
          .subscribe({ next: (m) => this.mastery.set(m), error: () => {} });
      },
      error: (e) => {
        if ([401, 403, 404].includes(e.status)) this.router.navigateByUrl('/');
        else this.error.set(failText(e.status));
      },
    });
  }
}
