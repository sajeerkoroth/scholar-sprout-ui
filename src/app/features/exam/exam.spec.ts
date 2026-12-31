import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Type } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { ExamSeasonPage } from './exam-season';
import { ExamSetup } from './exam-setup';
import { dateLabel, examToday, whenLabel } from './exam-text';

/** Synthetic data only. */
const KID = { id: 'kid-1', grade: 5 };
const URL = '/api/v1/children/kid-1';
const CHAPTERS = '/api/v1/chapters?grade=5&subject=MATHS';
const chapter = (n: number) => ({
  code: `NCERT.TB5.C0${n}`, publisher: 'NCERT', book: 'Test Book', number: n, title: `Chapter ${n}`,
  sourceUrl: `https://ncert.nic.in/test${n}.pdf`, outcomes: [], offlineActivities: [`Activity ${n}`],
});
const progress = (n: number, extra: object = {}) => ({
  ...chapter(n), outcomes: [{ id: 'O1', text: 'Add things', progress: 40 }], progress: 40, skillsMastered: 1,
  skillsInApp: 3, notInApp: ['Paper puzzles'], ...extra,
});
const season = (status: string, subject: object = {}) => ({
  id: 's-1', name: 'Half-yearly', status,
  subjects: [{ subject: 'MATHS', examDate: '2099-01-10', chapters: [progress(1)], ...subject }],
});

describe('Exam prep for a parent (#65)', () => {
  let http: HttpTestingController;
  let go: string[];
  let f: ComponentFixture<unknown>;
  const el = () => f.nativeElement as HTMLElement;
  const button = (text: string) =>
    [...el().querySelectorAll('button')].filter((b) => b.textContent!.trim() === text).at(-1)!;
  const click = (b: HTMLElement) => { b.click(); f.detectChanges(); };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([]),
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ childId: 'kid-1' }) } } }],
    });
    http = TestBed.inject(HttpTestingController);
    go = [];
    const router = TestBed.inject(Router);
    router.navigateByUrl = (url) => { go.push(String(url)); return Promise.resolve(true); };
    router.navigate = (commands) => { go.push(commands.join('/')); return Promise.resolve(true); };
  });
  afterEach(() => http.verify());

  const open = (type: Type<unknown>, kids: object[] = [KID]) => {
    f = TestBed.createComponent(type);
    f.detectChanges();
    http.expectOne('/api/v1/children').flush(kids);
  };
  const type = (selector: string, value: string) => {
    const input = el().querySelector<HTMLInputElement>(selector)!;
    input.value = value;
    input.dispatchEvent(new Event('input'));
    f.detectChanges();
  };

  /** The chapters of the other subjects, read only by the setup page. */
  const others = (english: object[] = []) => {
    http.expectOne('/api/v1/chapters?grade=5&subject=ENGLISH').flush(english);
    http.expectOne('/api/v1/chapters?grade=5&subject=SCIENCE').flush([]);
  };

  describe('setup', () => {
    const load = (seasons: object[] = [], books: object[] | null = [], english: object[] = []) => {
      open(ExamSetup);
      http.expectOne(`${URL}/books`).flush(books, books ? {} : { status: 500, statusText: 'Error' });
      http.expectOne(`${URL}/exam-seasons`).flush({ examMode: false, seasons });
      http.expectOne(CHAPTERS).flush([chapter(1), chapter(2)]);
      others(english);
      f.detectChanges();
    };

    it('creates a season from name, date and ticked chapters', () => {
      load([season('ARCHIVED')]);
      expect(el().querySelector('.pick')!.textContent).toContain('1. Chapter 1');
      expect(el().querySelector('.pick a')!.getAttribute('href')).toBe('https://ncert.nic.in/test1.pdf');
      expect(button('Start exam season').disabled).toBe(true);
      type('input[name=name]', ' Half-yearly ');
      type('input[name=date]', '2099-01-10');
      expect(button('Start exam season').disabled).toBe(true);
      click(el().querySelectorAll<HTMLInputElement>('input[type=checkbox]')[1]);
      click(button('Start exam season'));
      const req = http.expectOne({ method: 'POST', url: `${URL}/exam-seasons` });
      expect(req.request.body).toEqual({
        name: 'Half-yearly', subjects: [{ subject: 'MATHS', examDate: '2099-01-10', chapterCodes: ['NCERT.TB5.C02'] }],
      });
      req.flush(season('ACTIVE'));
      expect(go).toEqual(['/exam/kid-1']);
    });

    it('changes the active season, keeping a retired chapter and the other subjects', () => {
      const active = season('ACTIVE', { chapters: [progress(1), progress(9)] });
      active.subjects.unshift({ subject: 'ENGLISH', examDate: '2020-01-05', chapters: [progress(7)] }); // over
      load([active]);
      expect(el().textContent).toContain('The English exam was on Sun 5 Jan 2020');
      expect(el().querySelector<HTMLInputElement>('input[name=name]')!.value).toBe('Half-yearly');
      expect(el().textContent).toContain('2 of 3 chosen');
      const date = el().querySelector<HTMLInputElement>('input[name=date]')!;
      expect(date.value).toBe('2099-01-10');
      date.value = ''; // a half-typed date reads as empty; the field itself must be left alone
      date.dispatchEvent(new Event('input'));
      date.value = '2099-01-12';
      f.detectChanges();
      expect(date.value).toBe('2099-01-12');
      expect(button('Save changes').disabled).toBe(true);
      type('input[name=date]', '2099-01-10');
      click(button('Choose all'));
      click(button('Save changes'));
      const req = http.expectOne({ method: 'PUT', url: `${URL}/exam-seasons/s-1` });
      expect(req.request.body.subjects).toEqual([
        { subject: 'ENGLISH', examDate: '2020-01-05', chapterCodes: ['NCERT.TB5.C07'] },
        { subject: 'MATHS', examDate: '2099-01-10', chapterCodes: ['NCERT.TB5.C01', 'NCERT.TB5.C02', 'NCERT.TB5.C09'] },
      ]);
      req.flush('', { status: 400, statusText: 'Bad Request' });
      f.detectChanges();
      expect(el().querySelector('[role=alert]')!.textContent).toContain('exam date');
      expect(button('Save changes').disabled).toBe(false);
    });
  });

  describe('setup with two subjects (#171)', () => {
    const reader = (n: number) => ({ ...chapter(n), code: `NCERT.TR5.C0${n}`, book: 'Test Reader', title: `Story ${n}` });
    const load = (seasons: object[] = []) => {
      open(ExamSetup);
      http.expectOne(`${URL}/books`).flush([]);
      http.expectOne(`${URL}/exam-seasons`).flush({ examMode: false, seasons });
      http.expectOne(CHAPTERS).flush([chapter(1), chapter(2)]);
      others([reader(1), reader(2)]);
      f.detectChanges();
    };
    const subjects = () => [...el().querySelectorAll<HTMLInputElement>('input.subject')];
    const boxes = () => [...el().querySelectorAll<HTMLInputElement>('input.chapter')];
    const dates = () => [...el().querySelectorAll<HTMLInputElement>('input[type=date]')];
    const date = (n: number, value: string) => {
      dates()[n].value = value;
      dates()[n].dispatchEvent(new Event('input'));
      f.detectChanges();
    };

    it('saves each ticked subject with its own date and chapters', () => {
      load();
      expect(subjects().map((s) => s.checked)).toEqual([false, false]);
      type('input[name=name]', 'Half-yearly');
      expect(button('Start exam season').disabled).toBe(true);
      click(subjects()[0]);
      date(0, '2099-01-10');
      click(boxes()[0]);
      expect(button('Start exam season').disabled).toBe(false);
      click(subjects()[1]);
      expect(button('Start exam season').disabled).toBe(true); // English still needs its date and chapters
      date(1, '2099-01-12');
      click(boxes()[3]);
      click(button('Start exam season'));
      expect(http.expectOne({ method: 'POST', url: `${URL}/exam-seasons` }).request.body.subjects).toEqual([
        { subject: 'MATHS', examDate: '2099-01-10', chapterCodes: ['NCERT.TB5.C01'] },
        { subject: 'ENGLISH', examDate: '2099-01-12', chapterCodes: ['NCERT.TR5.C02'] },
      ]);
    });

    it('offers a tick for the one subject left when the others are over', () => {
      const s = season('ACTIVE', { examDate: '2020-01-05' });
      s.subjects.push({ subject: 'SCIENCE', examDate: '2099-01-10', chapters: [] });
      load([s]);
      expect(subjects().map((b) => b.checked)).toEqual([false]);
    });

    it('adds a subject to the active season, or takes one out, and keeps a typed date when ticked again', () => {
      load([season('ACTIVE')]);
      expect(subjects().map((s) => s.checked)).toEqual([true, false]);
      date(0, '2099-01-11');
      click(subjects()[0]);
      expect(dates()).toHaveLength(0);
      click(subjects()[0]);
      expect(dates()[0].value).toBe('2099-01-11');
      click(subjects()[1]);
      date(1, '2099-01-12');
      click(boxes()[2]);
      click(subjects()[0]);
      click(button('Save changes'));
      expect(http.expectOne({ method: 'PUT', url: `${URL}/exam-seasons/s-1` }).request.body.subjects).toEqual([
        { subject: 'ENGLISH', examDate: '2099-01-12', chapterCodes: ['NCERT.TR5.C01'] },
      ]);
    });
  });

  describe('textbook choice', () => {
    const acme = (n: number) => ({ ...chapter(n), code: `ACME.AM5.C0${n}`, publisher: 'Acme Books', book: 'A Maths Book', title: `Acme ${n}`, sourceUrl: undefined });
    const load = (seasons: object[] = [], books: object[] | null = []) => {
      open(ExamSetup);
      http.expectOne(`${URL}/books`).flush(books, books ? {} : { status: 500, statusText: 'Error' });
      http.expectOne(`${URL}/exam-seasons`).flush({ examMode: false, seasons });
      http.expectOne(CHAPTERS).flush([chapter(1), chapter(2), acme(1), acme(2)]);
      others();
      f.detectChanges();
    };
    const radios = () => [...el().querySelectorAll<HTMLInputElement>('input[type=radio]')];
    const boxes = () => [...el().querySelectorAll<HTMLInputElement>('input[type=checkbox]')];

    it('lists only the picked book and saves only its chapters', () => {
      load();
      expect(radios().map((r) => r.checked)).toEqual([true, false]);
      expect(el().textContent).not.toContain('Acme 1');
      click(boxes()[0]);
      click(radios()[1]);
      expect(el().textContent).toContain('0 of 2 chosen');
      expect(el().textContent).not.toContain('Chapter 1');
      expect(el().querySelector('.pdf')).toBeNull();
      click(boxes()[1]);
      type('input[name=name]', 'Half-yearly');
      type('input[name=date]', '2099-01-10');
      click(button('Start exam season'));
      const req = http.expectOne({ method: 'POST', url: `${URL}/exam-seasons` });
      expect(req.request.body.subjects[0].chapterCodes).toEqual(['ACME.AM5.C02']);
    });

    it('leaves a retired chapter behind when another book is picked', () => {
      load([season('ACTIVE', { chapters: [progress(1), progress(9)] })]);
      expect(el().textContent).toContain('2 of 3 chosen');
      click(radios()[1]);
      expect(el().textContent).toContain('0 of 2 chosen');
      click(boxes()[0]);
      click(button('Save changes'));
      const req = http.expectOne({ method: 'PUT', url: `${URL}/exam-seasons/s-1` });
      expect(req.request.body.subjects[0].chapterCodes).toEqual(['ACME.AM5.C01']);
    });

    it('still offers a book whose chapters are all retired to the season that uses it', () => {
      load([season('ACTIVE', { chapters: [{ ...progress(1), ...acme(8), book: 'Old Book' }] })]);
      expect(radios().map((r) => r.checked)).toEqual([false, false, true]);
      expect(el().textContent).toContain('1 of 1 chosen');
    });

    it('starts with the book of the last exam', () => {
      load([season('ARCHIVED', { chapters: [{ ...progress(1), ...acme(1) }] })]);
      expect(radios().map((r) => r.checked)).toEqual([false, true]);
    });

    const ACME_BOOK = { subject: 'MATHS', publisher: 'Acme Books', book: 'A Maths Book' };

    it('starts with the school book, before that of the last exam (#119)', () => {
      load([season('ARCHIVED')], [ACME_BOOK]);
      expect(radios().map((r) => r.checked)).toEqual([false, true]);
      click(radios()[0]); // another book for this exam only: the school book is not touched
      click(boxes()[0]);
      type('input[name=name]', 'Unit test');
      type('input[name=date]', '2099-01-10');
      click(button('Start exam season'));
      expect(http.expectOne({ method: 'POST', url: `${URL}/exam-seasons` }).request.body.subjects[0].chapterCodes)
        .toEqual(['NCERT.TB5.C01']);
    });

    it('keeps the book of the active season, whatever the school book is (#119)', () => {
      load([season('ACTIVE')], [ACME_BOOK]);
      expect(radios().map((r) => r.checked)).toEqual([true, false]);
    });

    it('still opens when the school book cannot be read (#119)', () => {
      load([], null);
      expect(radios().map((r) => r.checked)).toEqual([true, false]);
    });

    it('starts with the same publisher when the child has moved up a grade', () => {
      load([season('ARCHIVED', { chapters: [{ ...progress(1), ...acme(1), book: 'Grade 4 Book' }] })]);
      expect(radios().map((r) => r.checked)).toEqual([false, true]);
    });
  });

  describe('season page', () => {
    const answer = (examMode: boolean, seasons: object[], skills: object[] = []) => {
      http.expectOne(`${URL}/exam-seasons`).flush({ examMode, seasons });
      http.expectOne(`${URL}/carry-over`).flush({ skills });
      http.match(CHAPTERS).forEach((r) => r.flush([chapter(1)]));
      f.detectChanges();
    };

    it('shows progress, the risk the API reports and what to do at home', () => {
      open(ExamSeasonPage);
      answer(true, [season('ACTIVE', { behind: true, chapters: [progress(1, { notReady: true }), progress(2, { progress: undefined })] })]);
      expect(el().textContent).toContain('Behind');
      const [one, two] = [...el().querySelectorAll('.chapter')];
      expect(one.textContent).toContain('Not ready');
      expect(one.textContent).toContain('1 of 3 skills mastered');
      expect(one.textContent).toContain('Activity 1');
      expect(one.textContent).toContain('Paper puzzles');
      expect(one.querySelector('[role=progressbar]')!.getAttribute('aria-valuenow')).toBe('40');
      expect(two.textContent).toContain('No questions in the app yet');
      expect(two.textContent).not.toContain('Not ready');
    });

    it('turns exam mode off and ends the season only after a confirmation', () => {
      open(ExamSeasonPage);
      answer(true, [season('ACTIVE', { behind: false })]);
      expect(el().textContent).not.toContain('Behind');
      click(el().querySelector<HTMLElement>('[role=switch]')!);
      const mode = http.expectOne(`${URL}/exam-mode`);
      expect(mode.request.body).toEqual({ enabled: false });
      mode.flush({ enabled: false });
      http.expectOne('/api/v1/children').flush([KID]);
      answer(false, [season('ACTIVE', { behind: true })]);
      expect(el().textContent).toContain('Turn exam mode on');
      expect(el().textContent).not.toContain('A quest every day');
      expect(el().querySelector('[role=switch]')!.getAttribute('aria-checked')).toBe('false');

      click(button('End season'));
      http.expectNone(`${URL}/exam-seasons/s-1/archive`);
      click(button('End season')); // the one in the confirmation
      http.expectOne(`${URL}/exam-seasons/s-1/archive`).flush(season('ARCHIVED'));
      http.expectOne('/api/v1/children').flush([KID]);
      answer(false, [season('ARCHIVED')]);
      expect(el().textContent).toContain('No exam season yet');
    });

    it('says so beside what failed: the switch, then End season (#150)', () => {
      const fail = (url: string) => {
        http.expectOne(url).flush(null, { status: 500, statusText: 'Error' });
        f.detectChanges();
      };
      open(ExamSeasonPage);
      answer(true, [season('ACTIVE')]);
      click(el().querySelector<HTMLElement>('[role=switch]')!);
      fail(`${URL}/exam-mode`);
      expect(el().querySelector('.season [role=alert]')!.textContent).toContain('try again');
      click(button('End season'));
      click(button('End season'));
      fail(`${URL}/exam-seasons/s-1/archive`);
      expect(el().querySelector('.confirm [role=alert]')!.textContent).toContain('try again');
      expect(el().querySelectorAll('[role=alert]')).toHaveLength(1);
    });

    it('lists the carry-over skills after the exam', () => {
      open(ExamSeasonPage);
      answer(false, [season('FINISHED')], [{ skillCode: 'M.X', title: 'Adding tens', subject: 'MATHS', state: 'NEW', mastery: 0 }]);
      expect(el().querySelector('.carry')!.textContent).toContain('Adding tens');
      expect(el().querySelector('[role=switch]')).toBeNull();
    });

    it("goes Home for a child that is not the parent's", () => {
      open(ExamSeasonPage, []);
      expect(go).toEqual(['/']);
    });
  });

  it('counts days by the Qatar date', () => {
    expect(examToday(new Date('2026-12-20T21:00:00Z'))).toBe('2026-12-21');
    expect(whenLabel('2026-12-26', '2026-12-22')).toBe('in 4 days');
    expect(whenLabel('2026-12-22', '2026-12-22')).toBe('today');
    expect(whenLabel('2026-12-21', '2026-12-22')).toBe('exam done');
    expect(dateLabel('2026-12-26')).toBe('Sat 26 Dec 2026');
  });
});
