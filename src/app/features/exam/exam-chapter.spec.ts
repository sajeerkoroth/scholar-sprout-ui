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

  const open = (code: string) => {
    const f = TestBed.createComponent(ExamChapter);
    f.componentRef.setInput('code', code);
    f.detectChanges();
    http.expectOne('/api/v1/me/skills').flush({ grade: 5, skills: [] });
    http.expectOne('/api/v1/me/exam-seasons').flush(overview);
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

  it('goes Home when the chapter is not in the exam', () => {
    open('NCERT.TB5.C99');
    expect(go).toEqual(['/']);
  });
});
