import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { catchError, forkJoin, map, Observable, of, switchMap } from 'rxjs';
import { CarryOver, Chapter, ExamSeason, ExamService } from '../../core/api/exam.service';
import { ChildSummary, FamilyService } from '../../core/api/family.service';
import { ChapterReadiness, StatusLabel } from './chapter-readiness';
import { childLabel, dateLabel, failText, whenLabel } from './exam-text';
import { SUBJECT_LABEL } from '../../core/subjects';

interface View {
  child: ChildSummary;
  examMode: boolean;
  /** The active or finished season; archived ones are not shown. */
  season: ExamSeason | null;
  carryOver: CarryOver['skills'];
  /** Activities by chapter code. */
  atHome: Map<string, string[]>;
}

/**
 * The parent's page of a child's exam season (docs#65): exam mode, progress per chapter, "do at home" activities and,
 * after the exam, the skills still to master. "Behind" and "Not ready" come from the API, to parents only.
 */
@Component({
  selector: 'app-exam-season',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, NgTemplateOutlet, ChapterReadiness, StatusLabel],
  templateUrl: './exam-season.html',
  styleUrls: ['./parent.scss', './exam-season.scss'],
})
export class ExamSeasonPage implements OnInit {
  private readonly api = inject(ExamService);
  private readonly family = inject(FamilyService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly childId = inject(ActivatedRoute).snapshot.paramMap.get('childId')!;
  protected readonly subjectLabel = SUBJECT_LABEL;
  protected readonly childLabel = childLabel;
  protected readonly dateLabel = dateLabel;
  protected readonly whenLabel = whenLabel;

  protected readonly view = signal<View | null>(null);
  protected readonly busy = signal(false);
  protected readonly confirming = signal(false);
  protected readonly error = signal<string | null>(null);

  ngOnInit() {
    this.load();
  }

  protected load() {
    this.run(of(null));
  }

  protected setExamMode(on: boolean) {
    this.run(this.api.setExamMode(this.childId, on));
  }

  protected archive() {
    const season = this.view()?.season;
    if (season) this.run(this.api.archive(this.childId, season.id));
  }

  /** Does the change, then reads everything again so the page shows what the API holds. */
  private run(change: Observable<unknown>) {
    this.busy.set(true);
    this.error.set(null);
    change.pipe(switchMap(() => this.read()), takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (view) => {
        this.busy.set(false);
        this.confirming.set(false);
        if (view) this.view.set(view);
        else this.router.navigateByUrl('/');
      },
      error: (e) => {
        this.busy.set(false);
        if ([401, 403, 404].includes(e.status)) this.router.navigateByUrl('/');
        else this.error.set(failText(e.status));
      },
    });
  }

  private read(): Observable<View | null> {
    return this.family.listMyChildren().pipe(
      switchMap((kids) => {
        const child = kids.find((k) => k.id === this.childId);
        if (!child) return of(null);
        return forkJoin({ exams: this.api.getSeasons(child.id), carry: this.api.getCarryOver(child.id) }).pipe(
          switchMap(({ exams, carry }) => {
            const season = exams.seasons.find((s) => s.status !== 'ARCHIVED') ?? null;
            return this.activities(child, season).pipe(map((atHome) => ({
              child, examMode: exams.examMode, season, carryOver: carry.skills, atHome,
            })));
          }),
        );
      }),
    );
  }

  /** An extra: when the chapters cannot be read, the page shows without activities. */
  private activities(child: ChildSummary, season: ExamSeason | null): Observable<Map<string, string[]>> {
    if (!season?.subjects.length) return of(new Map());
    return forkJoin(season.subjects.map((s) =>
      this.api.listChapters(child.grade, s.subject).pipe(catchError(() => of<Chapter[]>([]))),
    )).pipe(map((lists) => new Map(lists.flat().map((c) => [c.code, c.offlineActivities]))));
  }
}
