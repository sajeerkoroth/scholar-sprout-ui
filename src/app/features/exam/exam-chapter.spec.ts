import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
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
  let http: HttpTestingController;
  let go: string[];

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    http = TestBed.inject(HttpTestingController);
    go = [];
    TestBed.inject(Router).navigateByUrl = (url) => { go.push(String(url)); return Promise.resolve(true); };
  });
  afterEach(() => {
    http.verify();
    delete document.documentElement.dataset['band'];
  });

  const mission = (n: number, done: boolean) => ({ code: `NCERT.TB5.C01.M${n}`, number: n, title: `Mission ${n}`, minutes: 4, done });
  const MISSIONS = {
    next: 'NCERT.TB5.C01.M2', doneToday: true,
    chapters: [
      { chapterCode: 'NCERT.TB5.C02', missions: [mission(9, false)] },
      { chapterCode: 'NCERT.TB5.C01', missions: [mission(1, true), mission(2, false), mission(3, false)] },
    ],
  };
  /** A null body is a failed read of the missions. */
  const open = (code: string, missions: object | null = { doneToday: false, chapters: [] }) => {
    const f = TestBed.createComponent(ExamChapter);
    f.componentRef.setInput('code', code);
    f.detectChanges();
    http.expectOne('/api/v1/me/skills').flush({ grade: 5, skills: [] });
    http.expectOne('/api/v1/me/exam-seasons').flush(overview);
    if (code === 'NCERT.TB5.C01') {
      http.expectOne('/api/v1/me/missions').flush(missions, missions ? {} : { status: 500, statusText: 'Error' });
    }
    f.detectChanges();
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
    expect(rows.map((a) => /Play next/.test(a.textContent!))).toEqual([false, true, false]);
    const path = el.querySelector('app-mission-path')!;
    expect(path.compareDocumentPosition(el.querySelector('.stars')!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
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
});
