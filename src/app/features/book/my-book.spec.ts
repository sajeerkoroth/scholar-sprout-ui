import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { WideScreen } from '../../core/layout/wide-screen';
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
    f.componentRef.setInput('subject', 'maths');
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
    expect(el.querySelector('h1')!.textContent!.trim()).toBe('Maths (Test Book)');
    const rows = [...el.querySelectorAll('app-book-chapters a')];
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

  it('puts the chapter the class is on first, with Continue (#148)', () => {
    const f = open([BOOK]);
    http.expectOne('/api/v1/me/books/MATHS').flush({
      ...BOOK, currentChapter: { code: 'NCERT.TB5.C02', number: 2, title: 'Chapter 2' }, chapters: [chapter(1), chapter(2)],
    });
    f.detectChanges();
    const top = (f.nativeElement as HTMLElement).querySelector('.top')!;
    expect(top.textContent).toContain('2. Chapter 2');
    expect(top.querySelector('.stars')?.getAttribute('aria-label')).toBe('3 of 5 stars');
    expect(top.querySelector('a')?.textContent).toBe('Continue');
    expect(top.querySelector('a')?.getAttribute('href')).toBe('/chapter/NCERT.TB5.C02');
    expect(go).toEqual([]);
  });

  describe('on a wide screen (#148)', () => {
    beforeEach(() => TestBed.inject(WideScreen).on.set(true));

    it('opens the chapter the class is on', () => {
      const f = open([BOOK]);
      http.expectOne('/api/v1/me/books/MATHS').flush({
        ...BOOK, currentChapter: { code: 'NCERT.TB5.C02', number: 2, title: 'Chapter 2' }, chapters: [chapter(1), chapter(2)],
      });
      f.detectChanges();
      expect(go).toEqual(['/chapter/NCERT.TB5.C02']);
    });

    it('offers Try again when the chapter page does not load', async () => {
      const book = { ...BOOK, currentChapter: { code: 'NCERT.TB5.C01', number: 1, title: 'Chapter 1' }, chapters: [chapter(1)] };
      TestBed.inject(Router).navigateByUrl = () => Promise.reject(new Error('offline'));
      const f = open([BOOK]);
      http.expectOne('/api/v1/me/books/MATHS').flush(book);
      f.detectChanges();
      await f.whenStable();
      f.detectChanges();
      const el = f.nativeElement as HTMLElement;
      expect(el.querySelector('[role=alert]')?.textContent).toContain('No connection');
      TestBed.inject(Router).navigateByUrl = (url) => { go.push(String(url)); return Promise.resolve(true); };
      el.querySelector('button')!.click();
      f.detectChanges();
      http.expectOne('/api/v1/me/books').flush([BOOK]);
      http.expectOne('/api/v1/me/books/MATHS').flush(book);
      f.detectChanges();
      expect(go).toEqual(['/chapter/NCERT.TB5.C01']);
    });

    it.each([['none is set', undefined], ['it is not in the book', { code: 'NCERT.TB5.C09', number: 9, title: 'Gone' }]])(
      'lists the chapters and asks when %s', (_, currentChapter) => {
        const f = open([BOOK]);
        http.expectOne('/api/v1/me/books/MATHS').flush({ ...BOOK, currentChapter, chapters: [chapter(1), chapter(2)] });
        f.detectChanges();
        const el = f.nativeElement as HTMLElement;
        expect(go).toEqual([]);
        expect(el.querySelectorAll('app-book-chapters a')).toHaveLength(2);
        expect(el.textContent).toContain('Which chapter is your class on?');
      });
  });

  it('reads the other book when only the subject changes, and drops a late answer (#171)', () => {
    const english = { subject: 'ENGLISH', publisher: 'NCERT', book: 'Test Reader' };
    const f = open([BOOK, english]);
    const late = http.expectOne('/api/v1/me/books/MATHS');
    f.componentRef.setInput('subject', 'english');
    f.detectChanges();
    expect(late.cancelled).toBe(true);
    http.expectOne('/api/v1/me/books').flush([BOOK, english]);
    http.expectOne('/api/v1/me/books/ENGLISH').flush({ ...english, chapters: [chapter(1)] });
    f.detectChanges();
    expect((f.nativeElement as HTMLElement).querySelector('h1')!.textContent!.trim()).toBe('English (Test Reader)');
  });

  it('goes Home for a subject there is not', () => {
    const f = TestBed.createComponent(MyBook);
    f.componentRef.setInput('subject', 'history');
    f.detectChanges();
    expect(go).toEqual(['/']);
  });

  it('goes Home without a book', () => {
    open([]);
    expect(go).toEqual(['/']);
  });
});
