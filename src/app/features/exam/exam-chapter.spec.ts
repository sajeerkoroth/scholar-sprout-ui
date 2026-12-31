import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { WideScreen } from '../../core/layout/wide-screen';
import { OidcSecurityService } from 'angular-auth-oidc-client';
import { of } from 'rxjs';
import { MenuService } from '../../core/menu/menu.service';
import { ExamChapter } from './exam-chapter';

/** Synthetic data only. */
const overview = {
  examMode: true,
  seasons: [{
    id: 's', name: 'Half-yearly', status: 'ACTIVE',
    subjects: [{
      subject: 'MATHS', examDate: '2099-01-10',
      chapters: [{
        code: 'NCERT.TB5.C01', book: 'Test Book', number: 1, title: 'Chapter one', progress: 80, notReady: true,
        sourceUrl: 'https://ncert.nic.in/test1.pdf', skillsMastered: 1, skillsInApp: 2, notInApp: ['Paper puzzles'],
        readyAt: '2026-12-20T05:00:00Z', outcomes: [{ id: 'O1', text: 'Add things', progress: 40 }],
      }],
    }],
  }],
};

describe('Exam chapter for a child (#66)', () => {
  window.scrollTo = () => {}; // not in jsdom
  let http: HttpTestingController;
  let go: string[];

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([]),
        { provide: OidcSecurityService, useValue: { isAuthenticated$: of({ isAuthenticated: true }) } }],
    });
    http = TestBed.inject(HttpTestingController);
    go = [];
    TestBed.inject(Router).navigateByUrl = (url) => { go.push(String(url)); return Promise.resolve(true); };
  });
  afterEach(() => {
    http.verify();
    delete document.documentElement.dataset['band'];
  });

  const mission = (n: number, done: boolean) => ({ code: `NCERT.TB5.C01.M${n}`, number: n, title: `Mission ${n}`, minutes: 4, done, points: done ? 0 : 15 });
  const MISSIONS = {
    next: 'NCERT.TB5.C01.M2', doneToday: true,
    chapters: [
      { chapterCode: 'NCERT.TB5.C02', missions: [mission(9, false)] },
      { chapterCode: 'NCERT.TB5.C01', missions: [mission(1, true), mission(2, false), mission(3, false)] },
    ],
  };
  const BOOK = { subject: 'MATHS', publisher: 'NCERT', book: 'Test Book' };
  const bookChapter = (n: number, extra: object = {}) => ({
    code: `NCERT.TB5.C0${n}`, publisher: 'NCERT', book: 'Test Book', number: n, title: `Book chapter ${n}`, progress: 20,
    skillsMastered: 0, skillsInApp: 2, notInApp: [], outcomes: [], ...extra,
  });
  let detect: () => void;
  let choose: (code: string) => void;
  /** A null `missions` or `book` is a failed read; no `book` is a child who follows none. */
  const open = (code: string, missions: object | null = { doneToday: false, chapters: [] }, book?: object | null) => {
    const f = TestBed.createComponent(ExamChapter);
    f.componentRef.setInput('code', code);
    f.detectChanges();
    http.expectOne('/api/v1/me/skills').flush({ grade: 5, skills: [] });
    http.expectOne('/api/v1/me/books').flush(book === undefined ? [] : [BOOK]);
    if (book !== undefined) {
      http.expectOne('/api/v1/me/books/MATHS').flush(book, book ? {} : { status: 500, statusText: 'Error' });
    }
    http.expectOne('/api/v1/me/exam-seasons').flush(overview);
    if (code === 'NCERT.TB5.C01' || (book && code === 'NCERT.TB5.C02')) {
      http.expectOne('/api/v1/me/missions').flush(missions, missions ? {} : { status: 500, statusText: 'Error' });
    }
    f.detectChanges();
    detect = () => f.detectChanges();
    choose = (next) => {
      f.componentRef.setInput('code', next);
      f.detectChanges();
    };
    return f.nativeElement as HTMLElement;
  };

  it('shows stars, badge, outcomes and the NCERT PDF, with no risk wording', () => {
    const el = open('NCERT.TB5.C01');
    expect(el.querySelector('h1')?.textContent).toBe('Chapter one');
    expect(el.querySelector('.stars')?.getAttribute('aria-label')).toBe('4 of 5 stars');
    expect(el.textContent).toContain('Chapter ready');
    expect(el.textContent).toContain('Add things');
    expect(el.textContent).not.toMatch(/not ready|behind|%|Paper puzzles/i);
    const pdf = el.querySelector<HTMLAnchorElement>('a.book')!;
    expect(pdf.getAttribute('href')).toBe('https://ncert.nic.in/test1.pdf');
    expect(pdf.rel).toBe('noopener noreferrer');
  });

  it('opens with the mission path of this chapter and keeps the PDF link (#107)', () => {
    const el = open('NCERT.TB5.C01', MISSIONS);
    const rows = [...el.querySelectorAll('app-mission-path a')];
    expect(rows.map((a) => a.getAttribute('href')))
      .toEqual(['/mission/NCERT.TB5.C01.M1', '/mission/NCERT.TB5.C01.M2', '/mission/NCERT.TB5.C01.M3']);
    expect(rows.map((a) => /Done/.test(a.textContent!))).toEqual([true, false, false]);
    expect(rows.map((a) => /15 points/.test(a.textContent!))).toEqual([false, true, true]);
    expect(rows.map((a) => /Play next/.test(a.textContent!))).toEqual([false, true, false]);
    const path = el.querySelector('app-mission-path')!;
    expect(path.compareDocumentPosition(el.querySelector('section')!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(el.querySelector('a.book')).not.toBeNull();
  });

  it.each([['has none', undefined], ['cannot be read', null]])('shows the rest when the mission path %s (#107)', (_, m) => {
    const el = open('NCERT.TB5.C01', m);
    expect(el.querySelector('app-mission-path')).toBeNull();
    expect(el.querySelector('a.book')).not.toBeNull();
  });

  it('goes Home when the chapter is not in the exam', () => {
    open('NCERT.TB5.C99');
    expect(go).toEqual(['/']);
  });

  describe('in the school book (#121)', () => {
    const practise = (el: HTMLElement) => el.querySelector('a[href^="/play/chapter/"]')?.getAttribute('href');
    const button = (el: HTMLElement) => [...el.querySelectorAll('button')].find((b) => b.textContent!.includes("We're on this chapter"));

    it('opens a chapter that is in no exam, with Practise', () => {
      const el = open('NCERT.TB5.C02', undefined, { ...BOOK, chapters: [bookChapter(1), bookChapter(2)] });
      expect(go).toEqual([]);
      expect(el.querySelector('h1')?.textContent).toBe('Book chapter 2');
      expect(practise(el)).toBe('/play/chapter/NCERT.TB5.C02');
    });

    it('offers Advanced only for a chapter that has advanced questions (#131)', () => {
      const advanced = (el: HTMLElement) => el.querySelector('a[href$="/advanced"]');
      const chapters = [bookChapter(1), bookChapter(2, { advanced: true })];
      const link = advanced(open('NCERT.TB5.C02', undefined, { ...BOOK, chapters }));
      expect(link?.textContent).toBe('Advanced');
      expect(link?.getAttribute('href')).toBe('/play/chapter/NCERT.TB5.C02/advanced');
    });

    it('offers no Advanced for a chapter without advanced questions (#131)', () => {
      const el = open('NCERT.TB5.C01', undefined, { ...BOOK, chapters: [bookChapter(1), bookChapter(2, { advanced: true })] });
      expect(practise(el)).toBe('/play/chapter/NCERT.TB5.C01');
      expect(el.querySelector('a[href$="/advanced"]')).toBeNull();
    });

    it('sets the chapter the class is on', () => {
      const el = open('NCERT.TB5.C02', undefined, { ...BOOK, chapters: [bookChapter(2)] });
      button(el)!.click();
      const fail = http.expectOne({ method: 'PUT', url: '/api/v1/me/books/MATHS/current-chapter' });
      expect(fail.request.body).toEqual({ chapterCode: 'NCERT.TB5.C02' });
      fail.flush(null, { status: 503, statusText: 'Error' });
      detect();
      expect(el.querySelector('[role=alert]')?.textContent).toContain('try again');
      button(el)!.click();
      http.expectOne({ method: 'PUT', url: '/api/v1/me/books/MATHS/current-chapter' }).flush(BOOK);
      detect();
      expect(el.textContent).toContain('Our class is here');
      expect(el.querySelector('[role=alert]')).toBeNull();
      expect(button(el)).toBeUndefined();
    });

    it('offers no Practise when the app has no questions for the chapter', () => {
      const none = bookChapter(2, { progress: undefined, skillsInApp: 0 });
      const el = open('NCERT.TB5.C02', undefined, {
        ...BOOK, currentChapter: { code: none.code, number: 2, title: none.title }, chapters: [none] });
      expect(practise(el)).toBeUndefined();
      expect(el.textContent).toContain('Use your book for this chapter');
      expect(el.textContent).toContain('Our class is here');
    });

    it('still opens an exam chapter when the book cannot be read', () => {
      const el = open('NCERT.TB5.C01', undefined, null);
      expect(el.querySelector('h1')?.textContent).toBe('Chapter one');
      expect(practise(el)).toBeUndefined();
    });

    it('opens an exam chapter without the book when it takes too long', () => {
      vi.useFakeTimers();
      try {
        const f = TestBed.createComponent(ExamChapter);
        f.componentRef.setInput('code', 'NCERT.TB5.C01');
        f.detectChanges();
        http.expectOne('/api/v1/me/skills').flush({ grade: 5, skills: [] });
        http.expectOne('/api/v1/me/exam-seasons').flush(overview);
        const slow = http.expectOne('/api/v1/me/books');
        f.detectChanges();
        expect(f.nativeElement.textContent).toContain('Loading');
        vi.advanceTimersByTime(4000);
        expect(slow.cancelled).toBe(true);
        http.expectOne('/api/v1/me/missions').flush({ doneToday: false, chapters: [] });
        f.detectChanges();
        expect(f.nativeElement.querySelector('h1').textContent).toBe('Chapter one');
      } finally {
        vi.useRealTimers();
      }
    });

    it('offers Try again for any other chapter when the book cannot be read', () => {
      const el = open('NCERT.TB5.C02', undefined, null);
      expect(el.querySelector('[role=alert]')).not.toBeNull();
      expect(go).toEqual([]);
    });
  });

  it.each([['Maths from a chapter of the book', 1, '/my-book/maths'], ['Home from an exam chapter outside it', 2, '/']])(
    'leads back to %s (#148)', (_, inBook, link) => {
      const el = open('NCERT.TB5.C01', undefined, { ...BOOK, chapters: [bookChapter(inBook)] });
      expect(el.querySelector('.back')?.getAttribute('href')).toBe(link);
      expect(el.querySelector('app-book-chapters')).toBeNull();
    });

  describe('with books in two subjects (#171)', () => {
    const ENGLISH = { ...BOOK, subject: 'ENGLISH', book: 'Test Reader' };
    const start = (maths: object | null) => {
      const f = TestBed.createComponent(ExamChapter);
      f.componentRef.setInput('code', 'NCERT.TB5.C02');
      f.detectChanges();
      http.expectOne('/api/v1/me/skills').flush({ grade: 5, skills: [] });
      http.expectOne('/api/v1/me/books').flush([BOOK, ENGLISH]);
      http.expectOne('/api/v1/me/books/MATHS').flush(maths, maths ? {} : { status: 500, statusText: 'Error' });
      http.expectOne('/api/v1/me/books/ENGLISH').flush({ ...ENGLISH, chapters: [bookChapter(2), bookChapter(3)] });
      http.expectOne('/api/v1/me/exam-seasons').flush({ examMode: false, seasons: [] });
      http.expectOne('/api/v1/me/missions').flush({ doneToday: false, chapters: [] });
      f.detectChanges();
      return f;
    };

    it('opens another chapter without reading again while the other book cannot be read', () => {
      TestBed.inject(WideScreen).on.set(true);
      const f = start(null);
      f.componentRef.setInput('code', 'NCERT.TB5.C03');
      f.detectChanges();
      expect(f.nativeElement.querySelector('h1').textContent).toBe('Book chapter 3');
    });

    it.each([['', { ...BOOK, chapters: [bookChapter(1)] }], [', also when the Maths book cannot be read', null]])(
      'belongs to the English book%s', (_, maths) => {
        const f = start(maths);
        const el = f.nativeElement as HTMLElement;
        expect(el.querySelector('.back')?.textContent).toBe('‹ English');
        expect(el.querySelector('.back')?.getAttribute('href')).toBe('/my-book/english');
        expect(TestBed.inject(MenuService).subject()).toBe('ENGLISH');
        [...el.querySelectorAll('button')].find((b) => b.textContent!.includes("We're on this chapter"))!.click();
        http.expectOne({ method: 'PUT', url: '/api/v1/me/books/ENGLISH/current-chapter' }).flush(ENGLISH);
        f.detectChanges();
        expect(el.textContent).toContain('Our class is here');
      });
  });

  describe('on a wide screen (#148)', () => {
    beforeEach(() => TestBed.inject(WideScreen).on.set(true));
    const rows = (el: HTMLElement) => [...el.querySelectorAll('app-book-chapters a')];
    const book = { ...BOOK, currentChapter: { code: 'NCERT.TB5.C01', number: 1, title: 'x' }, chapters: [bookChapter(1), bookChapter(2)] };

    it('has the chapters of the book beside it, and another one opens without reading again', () => {
      const el = open('NCERT.TB5.C01', MISSIONS, book);
      const open2 = () => rows(el).map((a) => a.getAttribute('aria-current'));
      expect(open2()).toEqual(['page', null]);
      expect(el.querySelectorAll('app-mission-path a')).toHaveLength(3);
      choose('NCERT.TB5.C02');
      expect(open2()).toEqual([null, 'page']);
      expect(el.querySelector('h1')?.textContent).toBe('Book chapter 2');
      expect(el.querySelectorAll('app-mission-path a')).toHaveLength(1);
      expect(rows(el).map((a) => /Our class is here/.test(a.textContent!))).toEqual([true, false]);
    });

    it('moves the label in the list when the class moves on', () => {
      const el = open('NCERT.TB5.C02', undefined, book);
      [...el.querySelectorAll('button')].find((b) => b.textContent!.includes("We're on this chapter"))!.click();
      http.expectOne({ method: 'PUT', url: '/api/v1/me/books/MATHS/current-chapter' }).flush(BOOK);
      detect();
      expect(rows(el).map((a) => /Our class is here/.test(a.textContent!))).toEqual([false, true]);
    });

    it('has no list beside an exam chapter outside the book', () => {
      const el = open('NCERT.TB5.C01', undefined, { ...BOOK, chapters: [bookChapter(2)] });
      expect(el.querySelector('h1')?.textContent).toBe('Chapter one');
      expect(rows(el)).toEqual([]);
      expect(el.querySelector('.back')?.getAttribute('href')).toBe('/');
    });
  });
});
