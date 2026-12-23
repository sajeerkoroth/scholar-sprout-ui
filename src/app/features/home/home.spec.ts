import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { OidcSecurityService } from 'angular-auth-oidc-client';
import { of } from 'rxjs';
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
  const exams = (body: object = NO_EXAM) => http.expectOne('/api/v1/me/exam-seasons').flush(body);

  it('shows a child the points bar, the Daily Mix Start and Log out', () => {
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
    expect(el.querySelector('a.start')?.getAttribute('href')).toBe('/play/mix');
    expect(el.textContent).toContain('120 / 1000'); // Grade 5 is Explorer
    expect([...el.querySelectorAll('button')].some((b) => b.textContent?.trim() === 'Log out')).toBe(true);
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

  it('shows the open Power-up in friendly words and Due and Rusty badges on skills', () => {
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
    expect(rows.find((r) => r?.startsWith('Times tables 6-9'))).not.toMatch(/Due|Rusty/);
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
      http.expectOne('/api/v1/me/exam-seasons').flush(null, { status: 503, statusText: 'Error' });
      f.detectChanges();
      const el = f.nativeElement as HTMLElement;
      expect(el.textContent).not.toContain('quest is done');
      [...el.querySelectorAll('button')].find((b) => b.textContent?.trim() === 'Try again')!.click();
      exams({ examMode: true, questToday: 'NOT_STARTED', seasons: [] });
      f.detectChanges();
      expect(el.querySelector('a.start')?.textContent?.trim()).toBe('Start');
    });

    it('offers no Daily Mix when exam mode cannot be read, and tries again', () => {
      const f = openHome();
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

  it('shows a parent no points bar and no Daily Mix', () => {
    const f = TestBed.createComponent(Home);
    f.detectChanges();
    http.expectOne('/api/v1/me').flush({ sub: 'p-1', roles: ['PARENT'] });
    http.expectOne('/api/v1/children').flush([]);
    f.detectChanges();
    const el = f.nativeElement as HTMLElement;
    expect(el.querySelector('app-points-bar')).toBeNull();
    expect(el.querySelector('a.start')).toBeNull();
  });
});
