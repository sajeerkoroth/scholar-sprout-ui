import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, input, OnInit, signal, WritableSignal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { map, Observable } from 'rxjs';
import { BookService, ChildBook } from '../../core/api/book.service';
import { ExamSeason, ExamService, ExamSubjectName } from '../../core/api/exam.service';
import { ChildSummary, FamilyService, SkillCatalog } from '../../core/api/family.service';
import { MenuService } from '../../core/menu/menu.service';
import { ChapterReadiness, StatusLabel } from '../exam/chapter-readiness';
import { childLabel, dateLabel, whenLabel } from '../exam/exam-text';
import { SUBJECT_ICON, SUBJECT_LABEL, SUBJECTS } from '../../core/subjects';
import { SkillList } from '../skills/skill-list';

/** What a card shows: its data, that it could not be read, or neither while it loads. */
interface Card<T> { data?: T; failed?: boolean }

/**
 * A parent's Home (docs#150): the children, then the picked child's school book (docs#119), exam prep (docs#65) and
 * skills. Each is read on its own, so one that fails says so and the others still show.
 */
@Component({
  selector: 'app-parent-home',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, SkillList, ChapterReadiness, StatusLabel],
  templateUrl: './parent-home.html',
  styleUrl: './parent-home.scss',
})
export class ParentHome implements OnInit {
  private readonly family = inject(FamilyService);
  private readonly bookApi = inject(BookService);
  private readonly examApi = inject(ExamService);
  private readonly destroyRef = inject(DestroyRef);

  readonly children = input.required<ChildSummary[]>();
  /** Shared with the menu, whose School book and Exam prep belong to this child. */
  protected readonly selected = inject(MenuService).child;

  /** The school books, in subject order. Maths is always listed, so a parent with no book yet is asked for one. */
  protected readonly book = signal<Card<{ subject: ExamSubjectName; book?: ChildBook }[]>>({});
  protected readonly exams = signal<Card<{ examMode: boolean; season?: ExamSeason }>>({});
  protected readonly skills = signal<Card<SkillCatalog>>({});
  protected readonly season = computed(() => this.exams().data?.season);

  protected readonly icon = SUBJECT_ICON;
  protected readonly subjectLabel = SUBJECT_LABEL;
  protected readonly childLabel = childLabel;
  protected readonly dateLabel = dateLabel;
  protected readonly whenLabel = whenLabel;

  /** Opens on the child looked at before, or on an only child. */
  ngOnInit() {
    const kids = this.children();
    const kid = kids.find((k) => k.id === this.selected()) ?? (kids.length === 1 ? kids[0] : null);
    if (kid) this.show(kid.id);
    else this.selected.set(null);
  }

  protected show(id: string) {
    this.selected.set(id);
    this.loadBook(id);
    this.loadExams(id);
    this.loadSkills(id);
  }

  protected loadBook(id: string) {
    this.read(id, this.book, this.bookApi.ofChild(id).pipe(map((books) => SUBJECTS
      .map((subject) => ({ subject, book: books.find((b) => b.subject === subject) }))
      .filter((s) => s.book || s.subject === 'MATHS'))));
  }

  protected loadExams(id: string) {
    this.read(id, this.exams, this.examApi.getSeasons(id).pipe(map(({ examMode, seasons }) =>
      ({ examMode, season: seasons.find((s) => s.status !== 'ARCHIVED') }))));
  }

  protected loadSkills(id: string) {
    this.read(id, this.skills, this.family.getChildSkills(id));
  }

  /** A late answer about another child than the one on screen is dropped. */
  private read<T>(id: string, card: WritableSignal<Card<T>>, source: Observable<T>) {
    card.set({});
    const show = (c: Card<T>) => { if (this.selected() === id) card.set(c); };
    source.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (data) => show({ data }),
      error: () => show({ failed: true }),
    });
  }
}
