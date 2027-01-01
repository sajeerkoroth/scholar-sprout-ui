import { DOCUMENT } from '@angular/common';
import { computed, effect, inject, Injectable, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRouteSnapshot, NavigationEnd, Router } from '@angular/router';
import { OidcSecurityService } from 'angular-auth-oidc-client';
import { catchError, filter, forkJoin, map, of, switchMap, timeout } from 'rxjs';
import { BookService } from '../api/book.service';
import { ExamSubjectName } from '../api/exam.service';
import { MasteryService } from '../api/mastery.service';
import { MeService } from '../api/me.service';
import { AllLessons, MissionService } from '../api/mission.service';
import { PassageService } from '../api/passage.service';
import { GradeBandService } from '../band/grade-band.service';
import { SUBJECT_LABEL, subjectOfPath, subjectOfSkill, subjectPath, SUBJECTS } from '../subjects';

/** What a route's `menu` says; `subject` stands for the subject on screen. */
type PageKey = 'home' | 'subject' | 'topics' | 'book' | 'exam' | 'rewards';
export type MenuKey = PageKey | ExamSubjectName;

export interface MenuItem {
  key: Exclude<MenuKey, 'subject'>;
  label: string;
  link: string;
}

/** The menu does not wait longer than this to learn which subjects the child has a book or lessons in. */
const BOOK_WAIT_MS = 4000;
/** Nor longer than this for anything: Log out must not wait for a server that does not answer. */
const LOAD_WAIT_MS = 8000;

const HOME: MenuItem = { key: 'home', label: 'Home', link: '/' };

/**
 * What the menu shows (docs#142). A page has the menu when its route says which item it belongs to
 * (`data: { menu: … }`); questions, missions and placement say nothing and have none.
 */
@Injectable({ providedIn: 'root' })
export class MenuService {
  private readonly oidc = inject(OidcSecurityService);
  private readonly router = inject(Router);
  private readonly meApi = inject(MeService);
  private readonly bookApi = inject(BookService);
  private readonly missionApi = inject(MissionService);
  private readonly passageApi = inject(PassageService);
  private readonly masteryApi = inject(MasteryService);
  private readonly band = inject(GradeBandService);

  private readonly signedIn = toSignal(this.oidc.isAuthenticated$.pipe(map((r) => r.isAuthenticated)), { initialValue: false });
  private readonly page = signal<PageKey | null>(null);
  private readonly role = signal<'STUDENT' | 'PARENT' | null>(null);
  /** The subjects the child follows a book in. */
  private readonly books = signal<ExamSubjectName[]>([]);
  /** The subjects that have topic lessons for the child, book or not (docs#181). */
  private readonly lessons = signal<ExamSubjectName[]>([]);
  /** There is a reading story (docs#179) or an English skill to practise; English has a page of its own (docs#209). */
  private readonly english = signal(false);
  /** Each has its own item (docs#171), which opens the book, or the lessons when there is no book; English opens its page. */
  private readonly subjects = computed(() => SUBJECTS.filter((s) => this.books().includes(s) || this.lessons().includes(s)
    || (s === 'ENGLISH' && this.english())));
  private state: 'idle' | 'loading' | 'done' = 'idle';

  /** The child a parent is looking at, kept while the app is open. School book and Exam prep belong to one child. */
  readonly child = signal<string | null>(null);
  /** The subject on screen. A chapter's address does not say it, so its page sets it; until then an only subject is taken. */
  readonly subject = signal<ExamSubjectName | null>(null);
  /** False until the items are known, so none moves under a finger. */
  readonly ready = signal(false);
  /** The item of the page on screen; null when the page has no menu. */
  readonly current = computed<MenuKey | null>(() => {
    const page = this.signedIn() ? this.page() : null;
    if (page !== 'subject') return page;
    return this.subject() ?? (this.subjects().length === 1 ? this.subjects()[0] : page);
  });
  /** Junior has the large top menu at every width. */
  readonly large = computed(() => this.role() === 'STUDENT' && this.band.isJunior());

  /** A parent is signed in; on a page only parents have, taken as true while the role is not known or could not be read. */
  private readonly isParent = computed(() => this.signedIn() && (this.role() === 'PARENT'
    || (this.role() === null && ['book', 'exam', 'rewards'].includes(this.page() ?? ''))));

  readonly items = computed<MenuItem[]>(() => {
    const items = [HOME];
    if (this.role() === 'STUDENT') {
      items.push(...this.subjects().map((s) => ({ key: s, label: SUBJECT_LABEL[s],
        link: s === 'ENGLISH' ? '/english' : `/${this.books().includes(s) ? 'my-book' : 'lessons'}/${subjectPath(s)}` })));
      if (!this.band.isJunior()) items.push({ key: 'topics', label: 'All topics', link: '/topics' });
    }
    const child = this.child();
    if (this.role() === 'PARENT' && child) {
      items.push({ key: 'book', label: 'School book', link: `/book/${encodeURIComponent(child)}` },
        { key: 'exam', label: 'Exam prep', link: `/exam/${encodeURIComponent(child)}` },
        { key: 'rewards', label: 'Rewards', link: `/rewards/${encodeURIComponent(child)}` });
    }
    return items;
  });

  constructor() {
    const root = inject(DOCUMENT).documentElement;
    // styles.scss turns this into the parents' look (docs#150); a child has data-band instead.
    effect(() => {
      if (this.isParent()) root.dataset['role'] = 'parent';
      else delete root.dataset['role'];
    });
    this.router.events.pipe(filter((e) => e instanceof NavigationEnd)).subscribe(() => {
      this.readPage();
      if (this.current()) this.load(); // after a failed read, the next page tries again
    });
    effect(() => {
      if (this.current()) this.load();
    });
  }

  logout() {
    this.oidc.logoff().subscribe();
  }

  private readPage() {
    let route: ActivatedRouteSnapshot = this.router.routerState.snapshot.root;
    while (route.firstChild) route = route.firstChild;
    this.page.set(route.data['menu'] ?? null);
    // From a book to one of its chapters the subject stays; any other page forgets it.
    const subject = subjectOfPath(route.paramMap.get('subject')) ?? route.data['subject'];
    if (subject || this.page() !== 'subject') this.subject.set(subject ?? null);
    const child = route.paramMap.get('childId');
    if (child) this.child.set(child);
  }

  /** Once per app load, or again on the next page when something failed. Home and Log out show either way. */
  private load() {
    if (this.state !== 'idle') return;
    this.state = 'loading';
    this.meApi.getMe().pipe(switchMap((me) => {
      if (!me.roles.includes('STUDENT')) {
        return of({ role: me.roles.includes('PARENT') ? 'PARENT' as const : null,
          books: [] as ExamSubjectName[] | null, lessons: { lessons: [], failed: false } as AllLessons, english: false as boolean | null });
      }
      const books = this.bookApi.mySubjects().pipe(timeout(BOOK_WAIT_MS), catchError(() => of(null)));
      const lessons = this.missionApi.allLessons();
      const stories = this.passageApi.getMine().pipe(map((o) => o.passages.length > 0), timeout(BOOK_WAIT_MS), catchError(() => of(null)));
      const skills = this.masteryApi.getMyMastery().pipe(map((o) => o.skills.some((s) => s.playable !== false && subjectOfSkill(s.skillCode) === 'ENGLISH')),
        timeout(BOOK_WAIT_MS), catchError(() => of(null)));
      return forkJoin([books, lessons, stories, skills, this.band.load()]).pipe(map(([b, l, s, k]) => ({ role: 'STUDENT' as const, books: b, lessons: l,
        english: s || k || (s === null || k === null ? null : false) })));
    }), timeout(LOAD_WAIT_MS)).subscribe({
      next: ({ role, books, lessons, english }) => {
        this.state = books === null || lessons.failed || english === null ? 'idle' : 'done'; // what could not be read is asked for again
        this.role.set(role);
        this.books.set(books ?? []);
        this.lessons.set(lessons.lessons.map((l) => l.subject));
        this.english.set(english ?? false);
        this.ready.set(true);
      },
      error: () => {
        this.state = 'idle';
        this.ready.set(true);
      },
    });
  }
}
