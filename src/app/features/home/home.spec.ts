import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { OidcSecurityService } from 'angular-auth-oidc-client';
import { of } from 'rxjs';
import { SpeechService } from '../../core/speech/speech.service';
import { examToday } from '../exam/exam-text';
import { Home } from './home';

/** Synthetic test users only. */
const fakeOidc = {
  isAuthenticated$: of({ isAuthenticated: true }),
  authorize: () => {},
  logoff: () => of(null),
};

describe('Home (S4 Today)', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [Home],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([]),
        { provide: OidcSecurityService, useValue: fakeOidc }],
    });
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => {
    http.verify();
    delete document.documentElement.dataset['band'];
  });

  const NO_EXAM = { examMode: false, seasons: [] };
  const NO_MISSIONS = { doneToday: false, chapters: [] };
  /** Missions are read only in exam mode; a null body is a failed read. */
  const missions = (body: object | null = NO_MISSIONS) =>
    http.expectOne('/api/v1/me/missions').flush(body, body ? {} : { status: 500, statusText: 'Error' });
  /** The child's book list; empty for a child without one. */
  const noBook = () => http.expectOne('/api/v1/me/books').flush([]);
  /** The Science lessons (docs#181), the stories (docs#179) and the reward (docs#159); none unless given. Cancelled when the exams could not be read. */
  const lessons = (body: object = { topics: [] }, stories: object = { passages: [] }, reward: object = {}) => {
    http.match('/api/v1/me/lessons/SCIENCE').filter((r) => !r.cancelled).forEach((r) => r.flush(body));
    http.match('/api/v1/me/lessons/ENGLISH').filter((r) => !r.cancelled).forEach((r) => r.flush({ topics: [] }));
    http.match('/api/v1/me/passages').filter((r) => !r.cancelled).forEach((r) => r.flush(stories));
    http.match('/api/v1/me/reward').filter((r) => !r.cancelled).forEach((r) => r.flush(reward));
  };
  const exams = (body: { examMode: boolean; [k: string]: unknown } = NO_EXAM, mine: object | null = NO_MISSIONS) => {
    noBook();
    lessons();
    http.expectOne('/api/v1/me/exam-seasons').flush(body);
    if (body.examMode) missions(mine);
  };

  it('shows a waiting Proof Round together with the Daily Mix, so neither Start moves under a finger', () => {
    const f = TestBed.createComponent(Home);
    f.detectChanges();
    http.expectOne('/api/v1/me').flush({ sub: 's-1', roles: ['STUDENT'] });
    http.expectOne('/api/v1/me/skills').flush({ grade: 5, skills: [] });
    http.expectOne('/api/v1/me/placement').flush({ subjects: [] });
    http.expectOne('/api/v1/me/mastery').flush({ skills: [] });
    http.expectOne('/api/v1/me/powerups').flush({ powerUps: [] });
    f.detectChanges();
    http.match('/api/v1/me/points').forEach((r) => r.flush({ today: 0, thisWeek: 0, dailyCap: 200, weeklyCap: 1000 }));
    const starts = () => [...(f.nativeElement as HTMLElement).querySelectorAll('a.start')].map((a) => a.getAttribute('href'));
    noBook();
    http.expectOne('/api/v1/me/exam-seasons').flush(NO_EXAM);
    f.detectChanges();
    expect(starts()).toEqual([]);
    lessons(undefined, undefined, { proof: { weekStart: '2026-12-13', lastDay: '2026-12-22', questions: 15, answered: 0, secondsPerQuestion: 90 } });
    f.detectChanges();
    expect(starts()).toEqual(['/play/proof', '/play/mix']);
  });

  it('shows a child the points bar and the Daily Mix Start', () => {
    const f = TestBed.createComponent(Home);
    f.detectChanges();
    http.expectOne('/api/v1/me').flush({ sub: 's-1', name: 'Test Student', roles: ['STUDENT'] });
    f.detectChanges();
    http.expectOne('/api/v1/me/skills').flush({ grade: 5, skills: [] });
    http.expectOne('/api/v1/me/placement').flush({ subjects: [{ subject: 'MATHS', status: 'DONE' }] });
    exams();
    http.expectOne('/api/v1/me/mastery').flush({ skills: [] });
    http.expectOne('/api/v1/me/powerups').flush({ powerUps: [] });
    http.expectOne('/api/v1/me/points').flush({ today: 9, thisWeek: 120, dailyCap: 200, weeklyCap: 1000 });
    f.detectChanges();
    const el = f.nativeElement as HTMLElement;
    expect(el.textContent).toContain('Hello, Test Student!');
    expect(el.querySelector('h1')?.textContent).toBe('Hello, Test Student!');
    expect(el.querySelector('header')?.textContent).toContain('Grade 5');
    expect(el.querySelector('.aloud')).toBeNull(); // Junior only
    expect(el.querySelector('a.start')?.getAttribute('href')).toBe('/play/mix');
    expect(el.textContent).toContain('120 / 1000'); // Grade 5 is Explorer
    expect(el.textContent).not.toMatch(/Log out|All topics/); // both are in the menu (#142)
  });

  it('sends a child whose placement is not done to /placement', () => {
    const go: string[] = [];
    TestBed.inject(Router).navigateByUrl = (url) => {
      go.push(String(url));
      return Promise.resolve(true);
    };
    const f = TestBed.createComponent(Home);
    f.detectChanges();
    http.expectOne('/api/v1/me').flush({ sub: 's-2', roles: ['STUDENT'] });
    http.expectOne('/api/v1/me/skills').flush({ grade: 2, skills: [] });
    http.expectOne('/api/v1/me/placement').flush({
      subjects: [{ subject: 'MATHS', status: 'DONE' }, { subject: 'ENGLISH', status: 'NOT_STARTED' }],
    });
    http.match('/api/v1/me/points').forEach((r) => r.flush({ today: 0, thisWeek: 0, dailyCap: 200, weeklyCap: 1000 }));
    expect(go).toEqual(['/placement']);
    http.expectNone('/api/v1/me/mastery');
  });

  it('shows the open Power-up in friendly words, and Due and Rusty skills to review', () => {
    const f = TestBed.createComponent(Home);
    f.detectChanges();
    http.expectOne('/api/v1/me').flush({ sub: 's-1', roles: ['STUDENT'] });
    http.expectOne('/api/v1/me/skills').flush({
      grade: 5,
      skills: [
        { code: 'M.MUL.FACTS.6-9', title: 'Times tables 6-9', subject: 'MATHS', grade: 3 },
        { code: 'M.MUL.FACTS.3-4', title: 'Times tables 3 and 4', subject: 'MATHS', grade: 3 },
        { code: 'E.SPELL.AI_AY', title: 'ai and ay', subject: 'ENGLISH', grade: 2 },
      ],
    });
    http.expectOne('/api/v1/me/placement').flush({ subjects: [] });
    exams();
    http.expectOne('/api/v1/me/mastery').flush({
      skills: [
        { skillCode: 'E.SPELL.AI_AY', mastery: 82, state: 'DUE', atoms: [] },
        { skillCode: 'M.MUL.FACTS.3-4', mastery: 40, state: 'RUSTY', atoms: [] },
        { skillCode: 'M.MUL.FACTS.6-9', mastery: 30, state: 'LEARNING', atoms: [] },
      ],
    });
    http.expectOne('/api/v1/me/powerups').flush({
      powerUps: [
        { id: 'a', status: 'ACTIVE', message: 'Building up your times tables!', progress: 40 },
        { id: 'b', status: 'DONE', message: 'Old one', progress: 100 },
      ],
    });
    f.detectChanges();
    http.expectOne('/api/v1/me/points').flush({ today: 0, thisWeek: 0, dailyCap: 200, weeklyCap: 1000 });
    f.detectChanges();
    const el = f.nativeElement as HTMLElement;
    const power = el.querySelector('.power')!;
    expect(power.textContent).toContain('Building up your times tables!');
    expect(power.textContent).not.toContain('Old one');
    expect(power.querySelector('[role="progressbar"]')?.getAttribute('aria-valuenow')).toBe('40');
    const rows = [...el.querySelectorAll('li')].map((li) => li.textContent?.replace(/\s+/g, ' ').trim());
    expect(rows.find((r) => r?.startsWith('ai and ay'))).toContain('Due');
    expect(rows.find((r) => r?.startsWith('Times tables 3 and 4'))).toContain('Rusty');
    expect(rows.map((x) => /Maths|English/.exec(x!)?.[0]).sort()).toEqual(['English', 'Maths']);
    expect(rows).toHaveLength(2);
  });

  describe('exam mode (#66)', () => {
    const openHome = () => {
      const f = TestBed.createComponent(Home);
      f.detectChanges();
      http.expectOne('/api/v1/me').flush({ sub: 's-1', roles: ['STUDENT'] });
      http.expectOne('/api/v1/me/skills').flush({ grade: 5, skills: [] });
      http.expectOne('/api/v1/me/placement').flush({ subjects: [] });
      http.expectOne('/api/v1/me/mastery').flush({ skills: [] });
      http.expectOne('/api/v1/me/powerups').flush({
        powerUps: [{ id: 'a', status: 'ACTIVE', message: 'Building up!', progress: 40 }],
      });
      f.detectChanges();
      http.expectOne('/api/v1/me/points').flush({ today: 0, thisWeek: 0, dailyCap: 200, weeklyCap: 1000 });
      return f;
    };
    const chapter = (n: number, extra: object) => ({
      code: `NCERT.TB5.C0${n}`, book: 'Test Book', number: n, title: `Chapter ${n}`, outcomes: [], notInApp: [],
      sourceUrl: 'https://ncert.nic.in/test.pdf', skillsMastered: 0, skillsInApp: 2, ...extra,
    });

    it('shows the quest, countdown, stars and badge instead of the Daily Mix, with no risk wording', () => {
      const f = openHome();
      const day = new Date(Date.parse(examToday()) + 5 * 86_400_000).toISOString().slice(0, 10);
      exams({
        examMode: true,
        seasons: [{
          id: 's', name: 'Half-yearly', status: 'ACTIVE',
          subjects: [
            { subject: 'ENGLISH', examDate: '2020-01-01', chapters: [chapter(9, { progress: 10 })] },
            // The API never sends these flags to a child; even if it did, Home must not show them.
            { subject: 'MATHS', examDate: day, behind: true, chapters: [
              chapter(1, { progress: 59, notReady: true }), chapter(2, { progress: 100, readyAt: '2026-12-20T05:00:00Z' }),
              chapter(3, {})] },
          ],
        }],
      });
      f.detectChanges();
      const el = f.nativeElement as HTMLElement;
      expect(el.querySelector('a.start')?.getAttribute('href')).toBe('/play/exam');
      expect(el.textContent).toContain('Maths in 5 days');
      expect(el.textContent).not.toMatch(/Daily Mix|Power-up|English|behind|not ready/i);
      const rows = [...el.querySelectorAll('.chapters a')];
      expect(rows.map((r) => r.getAttribute('href')))
        .toEqual(['/chapter/NCERT.TB5.C01', '/chapter/NCERT.TB5.C02', '/chapter/NCERT.TB5.C03']);
      const stars = rows.map((r) => r.querySelector('.stars')?.getAttribute('aria-label'));
      expect(stars).toEqual(['2 of 5 stars', '5 of 5 stars', undefined]);
      expect(rows[0].textContent).not.toContain('Chapter ready');
      expect(rows[1].textContent).toContain('Chapter ready');
      expect(rows[2].textContent).toContain('Use your book');
    });

    it.each([
      ['NOT_STARTED', 'Start'],
      ['IN_PROGRESS', 'Keep going'],
    ])('links to the quest while today is %s (#103)', (questToday, label) => {
      const f = openHome();
      exams({ examMode: true, questToday, seasons: [] });
      f.detectChanges();
      const el = f.nativeElement as HTMLElement;
      const link = el.querySelector('a.start')!;
      expect(link.textContent?.trim()).toBe(label);
      expect(link.getAttribute('href')).toBe('/play/exam');
      expect(el.textContent).not.toContain('quest is done');
      document.dispatchEvent(new Event('visibilitychange'));
      http.expectNone('/api/v1/me/exam-seasons');
    });

    it('says the quest is done for today, and reads it again when the app is back on screen (#103)', () => {
      const f = openHome();
      exams({ examMode: true, questToday: 'DONE', seasons: [] });
      f.detectChanges();
      const el = f.nativeElement as HTMLElement;
      expect(el.querySelector('a.start')).toBeNull();
      expect(el.textContent).toContain("Today's quest is done. Come back tomorrow!");
      document.dispatchEvent(new Event('visibilitychange'));
      exams({ examMode: true, questToday: 'NOT_STARTED', seasons: [] }); // the next day
      f.detectChanges();
      expect(el.querySelector('a.start')?.textContent?.trim()).toBe('Start');
      expect(el.textContent).not.toContain('quest is done');
    });

    it('offers Try again instead of an old done message when reading it again fails (#103)', () => {
      const f = openHome();
      exams({ examMode: true, questToday: 'DONE', seasons: [] });
      document.dispatchEvent(new Event('visibilitychange'));
      http.match('/api/v1/me/books').forEach((r) => r.flush([]));
        lessons();
        http.expectOne('/api/v1/me/exam-seasons').flush(null, { status: 503, statusText: 'Error' });
      f.detectChanges();
      const el = f.nativeElement as HTMLElement;
      expect(el.textContent).not.toContain('quest is done');
      [...el.querySelectorAll('button')].find((b) => b.textContent?.trim() === 'Try again')!.click();
      exams({ examMode: true, questToday: 'NOT_STARTED', seasons: [] });
      f.detectChanges();
      expect(el.querySelector('a.start')?.textContent?.trim()).toBe('Start');
    });

    describe('Learn first (#107)', () => {
      const QUEST = { examMode: true, questToday: 'NOT_STARTED', seasons: [] };
      const mission = (n: number, done: boolean) => ({ code: `NCERT.TB5.C01.M${n}`, number: n, title: `Mission ${n}`, minutes: 4, done, points: done ? 0 : 15 });
      const PATH = {
        next: 'NCERT.TB5.C01.M2', doneToday: false,
        chapters: [{ chapterCode: 'NCERT.TB5.C01', missions: [mission(1, true), mission(2, false)] }],
      };
      const starts = (el: HTMLElement) => [...el.querySelectorAll('.first a')].map((a) => a.getAttribute('href'));

      it('offers the next mission above the quest', () => {
        const f = openHome();
        exams(QUEST, PATH);
        f.detectChanges();
        const el = f.nativeElement as HTMLElement;
        expect(starts(el)).toEqual(['/mission/NCERT.TB5.C01.M2', '/play/exam']);
        expect(el.querySelector('.learn')?.textContent).toContain('Mission 2');
        expect(el.querySelector('.learn')?.textContent).toContain('15 points');
      });

      it.each([
        ['one is done today', { ...PATH, doneToday: true }],
        ['all are done', { ...PATH, next: undefined }],
        ['they cannot be read', null],
      ])('shows only the quest when %s', (_, mine) => {
        const f = openHome();
        exams(QUEST, mine);
        f.detectChanges();
        expect(starts(f.nativeElement)).toEqual(['/play/exam']);
      });

      it('keeps an unfinished quest when reading again after a mission fails', () => {
        const f = openHome();
        exams(QUEST, { ...PATH, doneToday: true });
        document.dispatchEvent(new Event('visibilitychange'));
        http.match('/api/v1/me/books').forEach((r) => r.flush([]));
        lessons();
        http.expectOne('/api/v1/me/exam-seasons').flush(null, { status: 503, statusText: 'Error' });
        f.detectChanges();
        const el = f.nativeElement as HTMLElement;
        expect(starts(el)).toEqual(['/play/exam']);
        expect(el.textContent).not.toContain('did not load');
      });

      it('offers the next mission again the next day', () => {
        const f = openHome();
        exams(QUEST, { ...PATH, doneToday: true });
        document.dispatchEvent(new Event('visibilitychange'));
        exams(QUEST, PATH);
        f.detectChanges();
        expect(starts(f.nativeElement)).toHaveLength(2);
      });
    });

    it('offers no Daily Mix when exam mode cannot be read, and tries again', () => {
      const f = openHome();
      http.match('/api/v1/me/books').forEach((r) => r.flush([]));
        lessons();
        http.expectOne('/api/v1/me/exam-seasons').flush(null, { status: 500, statusText: 'Error' });
      f.detectChanges();
      const el = f.nativeElement as HTMLElement;
      expect(el.querySelector('a.start')).toBeNull();
      [...el.querySelectorAll('button')].find((b) => b.textContent?.trim() === 'Try again')!.click();
      exams();
      f.detectChanges();
      expect(el.querySelector('a.start')?.getAttribute('href')).toBe('/play/mix');
    });
  });

  describe('To review (#54)', () => {
    const SKILLS = [
      { code: 'M.ONE', title: 'Skill one', subject: 'MATHS', grade: 2 },
      { code: 'M.TWO', title: 'Skill two', subject: 'MATHS', grade: 2 },
    ];
    const DUE = { skills: [
      { skillCode: 'M.TWO', mastery: 80, state: 'DUE', nextReviewAt: '2026-12-01T05:00:00Z', atoms: [] },
    ] };
    const POWER = { powerUps: [{ id: 'a', status: 'ACTIVE', message: 'Building up!', progress: 40 }] };
    /** A null body is a failed read. */
    const open = (exam: object | null, mastery: object | null, powerUps: object | null) => {
      const f = TestBed.createComponent(Home);
      f.detectChanges();
      http.expectOne('/api/v1/me').flush({ sub: 's-1', roles: ['STUDENT'] });
      http.expectOne('/api/v1/me/skills').flush({ grade: 2, skills: SKILLS });
      http.expectOne('/api/v1/me/placement').flush({ subjects: [] });
      const answer = (url: string, body: object | null) =>
        http.expectOne(url).flush(body, body ? {} : { status: 500, statusText: 'Error' });
      noBook();
      lessons();
      answer('/api/v1/me/exam-seasons', exam);
      if (exam && 'examMode' in exam && exam.examMode) missions();
      answer('/api/v1/me/mastery', mastery);
      answer('/api/v1/me/powerups', powerUps);
      f.detectChanges();
      http.expectOne('/api/v1/me/points').flush({ today: 0, thisWeek: 0, dailyCap: 200, weeklyCap: 1000 });
      f.detectChanges();
      return f.nativeElement as HTMLElement;
    };
    const links = (el: HTMLElement) => [...el.querySelectorAll('app-review-list a')].map((a) => a.getAttribute('href'));
    const before = (a: Element, b: Element) => !!(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);

    it('sits between the Daily Mix and the link to all topics, with one Power-up', () => {
      const el = open(NO_EXAM, DUE, POWER);
      expect(links(el)).toEqual(['/play/skill/M.TWO']);
      expect(el.querySelectorAll('.power')).toHaveLength(1);
      const review = el.querySelector('app-review-list')!;
      const topics = el.querySelector('a[href="/topics"]')!; // Junior: the menu has no All topics
      expect(before(el.querySelector('a.start')!, review)).toBe(true);
      expect(before(review, topics)).toBe(true);
      expect(el.querySelector('app-skill-list')).toBeNull();
    });

    it('keeps the quest first and the Power-up hidden in exam mode', () => {
      const el = open({ examMode: true, questToday: 'NOT_STARTED', seasons: [] }, DUE, POWER);
      expect(links(el)).toEqual(['/play/skill/M.TWO']);
      expect(before(el.querySelector('a.start')!, el.querySelector('app-review-list')!)).toBe(true);
      expect(el.textContent).not.toContain('Power-up');
    });

    it('is hidden in exam mode when only a Power-up is open', () => {
      const el = open({ examMode: true, questToday: 'NOT_STARTED', seasons: [] }, { skills: [] }, POWER);
      expect(el.textContent).not.toMatch(/To review|Power-up/);
    });

    it('shows due skills but no Power-up when exam mode cannot be read', () => {
      const el = open(null, DUE, POWER);
      expect(links(el)).toEqual(['/play/skill/M.TWO']);
      expect(el.textContent).not.toContain('Power-up');
    });

    it('still shows the Power-up when mastery fails, and due skills when Power-ups fail', () => {
      let el = open(NO_EXAM, null, POWER);
      expect(links(el)).toEqual([]);
      expect(el.querySelector('.power')?.textContent).toContain('Building up!');
      el = open(NO_EXAM, DUE, null);
      expect(links(el)).toEqual(['/play/skill/M.TWO']);
      expect(el.querySelector('.power')).toBeNull();
    });

    it('is hidden, with the link to all topics still there, when both reads fail', () => {
      const el = open(NO_EXAM, null, null);
      expect(el.textContent).not.toContain('To review');
      expect(el.querySelector('a[href="/topics"]')).not.toBeNull();
    });
  });

  describe('My subjects (#144)', () => {
    const CURRENT = { code: 'NCERT.TB5.C02', number: 2, title: 'Chapter 2' };
    const chapter = (n: number, extra: object = {}) => ({
      code: `NCERT.TB5.C0${n}`, publisher: 'NCERT', book: 'Test Book', number: n, title: `Chapter ${n}`, outcomes: [],
      notInApp: [], progress: 40, skillsMastered: 0, skillsInApp: 2, ...extra,
    });
    /** `book` null: the book itself cannot be read. */
    const open = (book: object | null, exam: { examMode: boolean; [k: string]: unknown } = NO_EXAM, grade = 5, english?: object) => {
      const f = TestBed.createComponent(Home);
      f.detectChanges();
      http.expectOne('/api/v1/me').flush({ sub: 's-1', roles: ['STUDENT'] });
      http.expectOne('/api/v1/me/skills').flush({ grade, skills: [{ code: 'M.ONE', title: 'Skill one', subject: 'MATHS', grade: 5 }] });
      http.expectOne('/api/v1/me/placement').flush({ subjects: [] });
      const base = { subject: 'MATHS', publisher: 'NCERT', book: 'Test Book' };
      http.expectOne('/api/v1/me/books').flush(english ? [base, english] : [base]);
      if (english) http.expectOne('/api/v1/me/books/ENGLISH').flush(english);
      http.expectOne('/api/v1/me/books/MATHS').flush(book && { ...base, chapters: [chapter(1), chapter(2)], ...book },
        book ? {} : { status: 500, statusText: 'Error' });
      lessons();
      http.expectOne('/api/v1/me/exam-seasons').flush(exam);
      if (exam.examMode) missions();
      http.expectOne('/api/v1/me/mastery').flush({ skills: [] });
      http.expectOne('/api/v1/me/powerups').flush({ powerUps: [] });
      f.detectChanges();
      http.expectOne('/api/v1/me/points').flush({ today: 0, thisWeek: 0, dailyCap: 200, weeklyCap: 1000 });
      f.detectChanges();
      return f;
    };
    /** Every link of the page, in order. */
    const links = (el: HTMLElement) => [...el.querySelectorAll('a')].map((a) => a.getAttribute('href'));
    const card = (el: HTMLElement) => el.querySelector('app-subject-card')?.textContent?.replace(/\s+/g, ' ').trim();

    it('comes after the Daily Mix, and opens the current chapter', () => {
      const el = open({ currentChapter: CURRENT }).nativeElement as HTMLElement;
      expect(links(el)).toEqual(['/play/mix', '/find/maths', '/chapter/NCERT.TB5.C02']);
      expect(card(el)).toBe('Maths (Test Book)2. Chapter 22/5');
      expect(el.textContent).not.toMatch(/Learn|Practise/); // on the chapter page
    });

    it('says to use the paper book when the app has nothing for the chapter', () => {
      const none = chapter(2, { progress: undefined, skillsInApp: 0 });
      const el = open({ currentChapter: CURRENT, chapters: [none] }).nativeElement as HTMLElement;
      expect(card(el)).toContain('Use your book');
      expect(el.querySelector('app-subject-card .stars')).toBeNull();
    });

    it('asks which chapter the class is on when none is set, and opens the book', () => {
      const el = open({}).nativeElement as HTMLElement;
      expect(card(el)).toContain('Which chapter is your class on?');
      expect(links(el)).toEqual(['/play/mix', '/find/maths', '/my-book/maths']);
    });

    it('is between the quest and the exam chapters in exam mode', () => {
      const el = open({ currentChapter: CURRENT }, { examMode: true, questToday: 'NOT_STARTED', seasons: [{
        id: 's', name: 'Half-yearly', status: 'ACTIVE',
        subjects: [{ subject: 'MATHS', examDate: examToday(), chapters: [chapter(1)] }],
      }] }).nativeElement as HTMLElement;
      expect(links(el)).toEqual(['/play/exam', '/find/maths', '/chapter/NCERT.TB5.C02', '/chapter/NCERT.TB5.C01']);
    });

    it('is not there when the book cannot be read', () => {
      const el = open(null).nativeElement as HTMLElement;
      expect(links(el)).toEqual(['/play/mix', '/find/maths']);
      expect(el.textContent).not.toMatch(/My subjects|Test Book/);
    });

    it('has a card for each book, also when another cannot be read (#171)', () => {
      const english = { subject: 'ENGLISH', publisher: 'NCERT', book: 'Test Reader', chapters: [] };
      const cards = (el: HTMLElement) => [...el.querySelectorAll('app-subject-card strong')].map((s) => s.textContent);
      expect(cards(open({ currentChapter: CURRENT }, NO_EXAM, 5, english).nativeElement)).toEqual(['Maths', 'English']);
      const el = open(null, NO_EXAM, 5, english).nativeElement as HTMLElement;
      expect(cards(el)).toEqual(['English']);
      expect(links(el)).toEqual(['/play/mix', '/find/maths', '/my-book/english']);
    });

    it('has a card for the lessons of a subject, with or without books (#181)', () => {
      const lesson = (n: number, done: boolean) => ({ code: `S.ONE.L${n}`, number: n, title: `Lesson ${n}`, minutes: 4, done, points: done ? 0 : 15 });
      const openWith = (next: string | undefined) => {
        const f = TestBed.createComponent(Home);
        f.detectChanges();
        http.expectOne('/api/v1/me').flush({ sub: 's-1', roles: ['STUDENT'] });
        http.expectOne('/api/v1/me/skills').flush({ grade: 5, skills: [] });
        http.expectOne('/api/v1/me/placement').flush({ subjects: [] });
        noBook();
        lessons({ next, topics: [{ skillCode: 'S.ONE', title: 'Water', lessons: [lesson(1, true), lesson(2, !next)] }] });
        http.expectOne('/api/v1/me/exam-seasons').flush(NO_EXAM);
        http.expectOne('/api/v1/me/mastery').flush({ skills: [] });
        http.expectOne('/api/v1/me/powerups').flush({ powerUps: [] });
        f.detectChanges();
        http.expectOne('/api/v1/me/points').flush({ today: 0, thisWeek: 0, dailyCap: 200, weeklyCap: 1000 });
        return f.nativeElement as HTMLElement;
      };
      const el = openWith('S.ONE.L2');
      expect(links(el)).toEqual(['/play/mix', '/find/maths', '/lessons/science']);
      expect(el.querySelector('app-lesson-card')?.textContent).toMatch(/Science lessons.*Next: Lesson 2.*15 points/s);
      expect(openWith(undefined).querySelector('app-lesson-card')?.textContent).toContain('All done');
    });

    it('has a card for the reading stories, when there are any (#179)', () => {
      const openWith = (next: string | undefined) => {
        const f = TestBed.createComponent(Home);
        f.detectChanges();
        http.expectOne('/api/v1/me').flush({ sub: 's-1', roles: ['STUDENT'] });
        http.expectOne('/api/v1/me/skills').flush({ grade: 2, skills: [] });
        http.expectOne('/api/v1/me/placement').flush({ subjects: [] });
        noBook();
        lessons({ topics: [] }, { next, passages: [{ code: 'E.PASSAGE.A', title: 'A test story', parts: 1, partsDone: next ? 0 : 1 }] });
        http.expectOne('/api/v1/me/exam-seasons').flush(NO_EXAM);
        http.expectOne('/api/v1/me/mastery').flush({ skills: [] });
        http.expectOne('/api/v1/me/powerups').flush({ powerUps: [] });
        f.detectChanges();
        http.expectOne('/api/v1/me/points').flush({ today: 0, thisWeek: 0, dailyCap: 200, weeklyCap: 1000 });
        return f.nativeElement as HTMLElement;
      };
      const el = openWith('E.PASSAGE.A');
      expect(links(el)).toContain('/stories');
      expect(el.querySelector('app-story-card')?.textContent).toContain('Next: A test story');
      expect(openWith(undefined).querySelector('app-story-card')?.textContent).toContain('All done');
    });

    it('shows the book it has when another one does not answer (#171)', () => {
      vi.useFakeTimers();
      try {
        const f = TestBed.createComponent(Home);
        f.detectChanges();
        http.expectOne('/api/v1/me').flush({ sub: 's-1', roles: ['STUDENT'] });
        http.expectOne('/api/v1/me/skills').flush({ grade: 5, skills: [] });
        http.expectOne('/api/v1/me/placement').flush({ subjects: [] });
        const base = { subject: 'MATHS', publisher: 'NCERT', book: 'Test Book' };
        http.expectOne('/api/v1/me/books').flush([base, { ...base, subject: 'ENGLISH' }]);
        http.expectOne('/api/v1/me/books/MATHS').flush({ ...base, chapters: [chapter(1)] });
        lessons();
        http.expectOne('/api/v1/me/exam-seasons').flush(NO_EXAM);
        http.expectOne('/api/v1/me/mastery').flush({ skills: [] });
        http.expectOne('/api/v1/me/powerups').flush({ powerUps: [] });
        vi.advanceTimersByTime(4000);
        expect(http.expectOne('/api/v1/me/books/ENGLISH').cancelled).toBe(true);
        f.detectChanges();
        http.expectOne('/api/v1/me/points').flush({ today: 0, thisWeek: 0, dailyCap: 200, weeklyCap: 1000 });
        expect(card(f.nativeElement)).toContain('Maths (Test Book)');
      } finally {
        vi.useRealTimers();
      }
    });

    it('reads the main card and the subjects aloud for Junior', () => {
      const speech = TestBed.inject(SpeechService);
      speech.available.set(true); // jsdom has no speech
      const said: string[] = [];
      speech.speak = (text) => said.push(text);
      const el = open({ currentChapter: CURRENT }, NO_EXAM, 2).nativeElement as HTMLElement;
      el.querySelectorAll<HTMLElement>('.aloud').forEach((b) => b.click());
      expect(said).toEqual(["Daily Mix. Today's practice, picked for you.",
        'My subjects. Maths, Test Book. Chapter 2. Chapter 2.']);
    });
  });

  it('shows a parent no points bar and no Daily Mix', () => {
    const f = TestBed.createComponent(Home);
    f.detectChanges();
    http.expectOne('/api/v1/me').flush({ sub: 'p-1', roles: ['PARENT'] });
    http.expectOne('/api/v1/children').flush([]);
    f.detectChanges();
    const el = f.nativeElement as HTMLElement;
    expect(el.querySelector('app-points-bar')).toBeNull();
    expect(el.querySelector('a.start')).toBeNull();
    expect([...el.querySelectorAll('h1')].map((h) => h.textContent)).toEqual(['Parent overview']);
    expect(el.textContent).toContain('No children are linked');
  });
});
