import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { MyBook } from './my-book';

/** Synthetic data only. */
const BOOK = { subject: 'MATHS', publisher: 'NCERT', book: 'Test Book' };
const chapter = (n: number, extra: object = {}) => ({
  code: `NCERT.TB5.C0${n}`, publisher: 'NCERT', book: 'Test Book', number: n, title: `Chapter ${n}`, progress: 60,
  skillsMastered: 1, skillsInApp: 2, notInApp: [], outcomes: [], ...extra,
});

describe('My book (#121)', () => {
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

  const open = (books: object[]) => {
    const f = TestBed.createComponent(MyBook);
    f.detectChanges();
    http.expectOne('/api/v1/me/skills').flush({ grade: 5, skills: [] });
    http.expectOne('/api/v1/me/books').flush(books);
    return f;
  };

  it('lists every chapter in book order with stars and marks the current one', () => {
    const f = open([BOOK]);
    http.expectOne('/api/v1/me/books/MATHS').flush({
      ...BOOK, currentChapter: { code: 'NCERT.TB5.C02', number: 2, title: 'Chapter 2' },
      chapters: [chapter(1), chapter(2), chapter(3, { progress: undefined, skillsInApp: 0 })],
    });
    f.detectChanges();
    const el = f.nativeElement as HTMLElement;
    expect(el.querySelector('h1')!.textContent).toBe('Maths (Test Book)');
    const rows = [...el.querySelectorAll('a[href^="/chapter/"]')];
    expect(rows.map((r) => r.getAttribute('href')))
      .toEqual(['/chapter/NCERT.TB5.C01', '/chapter/NCERT.TB5.C02', '/chapter/NCERT.TB5.C03']);
    expect(rows.map((r) => /Our class is here/.test(r.textContent!))).toEqual([false, true, false]);
    expect(rows[0].querySelector('.stars')?.getAttribute('aria-label')).toBe('3 of 5 stars');
    expect(rows[2].textContent).toContain('Use your book');
    expect(el.textContent).not.toContain('Which chapter');
  });

  it('says how to set the current chapter, and tries again after an error', () => {
    const f = open([BOOK]);
    http.expectOne('/api/v1/me/books/MATHS').flush(null, { status: 503, statusText: 'Error' });
    f.detectChanges();
    const el = f.nativeElement as HTMLElement;
    el.querySelector('button')!.click();
    http.expectOne('/api/v1/me/books').flush([BOOK]);
    http.expectOne('/api/v1/me/books/MATHS').flush({ ...BOOK, chapters: [chapter(1)] });
    f.detectChanges();
    expect(el.textContent).toContain('Which chapter is your class on?');
  });

  it('goes Home without a book', () => {
    open([]);
    expect(go).toEqual(['/']);
  });
});
