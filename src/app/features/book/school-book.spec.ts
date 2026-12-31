import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { SchoolBook } from './school-book';

/** Synthetic data only. */
const BOOKS = '/api/v1/children/kid-1/books';
const MATHS = `${BOOKS}/MATHS`;
const chapter = (publisher: string, book: string, code: string, n: number) =>
  ({ code: `${code}.C0${n}`, publisher, book, number: n, title: `${book} ${n}`, outcomes: [], offlineActivities: [] });
const CHAPTERS = [1, 2].flatMap((n) => [chapter('NCERT', 'Test Book', 'NCERT.TB5', n)])
  .concat([1, 2].map((n) => chapter('Acme Books', 'Acme Maths', 'ACME.AM5', n)));
const SAVED = {
  subject: 'MATHS', publisher: 'Acme Books', book: 'Acme Maths',
  currentChapter: { code: 'ACME.AM5.C02', number: 2, title: 'Acme Maths 2' },
};

describe('School book for a parent (#119)', () => {
  let http: HttpTestingController;
  let go: string[];
  let f: ComponentFixture<SchoolBook>;
  const el = () => f.nativeElement as HTMLElement;
  const radios = () => [...el().querySelectorAll<HTMLInputElement>('input[type=radio]')];
  const select = () => el().querySelector('select');
  const pick = (n: number) => { radios()[n].click(); f.detectChanges(); };
  const choose = (code: string) => {
    select()!.value = code;
    select()!.dispatchEvent(new Event('change'));
    f.detectChanges();
  };
  const save = () => { el().querySelector<HTMLButtonElement>('button[type=submit]')!.click(); f.detectChanges(); };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([]),
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ childId: 'kid-1' }) } } }],
    });
    http = TestBed.inject(HttpTestingController);
    go = [];
    TestBed.inject(Router).navigateByUrl = (url) => { go.push(String(url)); return Promise.resolve(true); };
  });
  afterEach(() => http.verify());

  const open = (books: object[] = [], kids: object[] = [{ id: 'kid-1', grade: 5 }], english: object[] = []) => {
    f = TestBed.createComponent(SchoolBook);
    f.detectChanges();
    http.expectOne('/api/v1/children').flush(kids);
    if (kids.length) {
      http.expectOne('/api/v1/chapters?grade=5&subject=MATHS').flush(CHAPTERS);
      http.expectOne('/api/v1/chapters?grade=5&subject=ENGLISH').flush(english);
      http.expectOne('/api/v1/chapters?grade=5&subject=SCIENCE').flush([]);
      http.expectOne(BOOKS).flush(books);
    }
    f.detectChanges();
  };

  it('saves the picked book, then its current chapter', () => {
    open();
    expect(radios().map((r) => r.checked)).toEqual([false, false, true]); // no book yet: "not listed"
    expect(select()).toBeNull();
    pick(1);
    expect([...select()!.options].map((o) => o.textContent!.trim())).toEqual(['Not sure yet', '1. Acme Maths 1', '2. Acme Maths 2']);
    choose('ACME.AM5.C02');
    save();
    const book = http.expectOne({ method: 'PUT', url: MATHS });
    expect(book.request.body).toEqual({ publisher: 'Acme Books', book: 'Acme Maths' });
    // Nothing can change until the save is over, so "Saved" is always about what is shown.
    expect(el().querySelector<HTMLButtonElement>('button[type=submit]')!.disabled).toBe(true);
    expect(el().querySelector<HTMLFieldSetElement>('fieldset')!.disabled).toBe(true);
    expect(select()!.disabled).toBe(true);
    book.flush(SAVED);
    const current = http.expectOne({ method: 'PUT', url: `${MATHS}/current-chapter` });
    expect(current.request.body).toEqual({ chapterCode: 'ACME.AM5.C02' });
    current.flush(SAVED);
    f.detectChanges();
    expect(el().querySelector('[role=status]')!.textContent).toContain('Saved');
    expect(el().querySelector<HTMLFieldSetElement>('fieldset')!.disabled).toBe(false);
  });

  it('opens on the saved book and chapter; another book starts with no chapter', () => {
    open([SAVED]);
    expect(radios().map((r) => r.checked)).toEqual([false, true, false]);
    expect(select()!.value).toBe('ACME.AM5.C02');
    pick(0);
    expect(select()!.value).toBe('');
    save();
    http.expectOne({ method: 'PUT', url: MATHS }).flush({ ...SAVED, publisher: 'NCERT', book: 'Test Book' });
    const current = http.expectOne({ method: 'PUT', url: `${MATHS}/current-chapter` });
    expect(JSON.stringify(current.request.body)).toBe('{}'); // no code clears it
    current.flush(SAVED);
  });

  it('clears the book when it is not listed', () => {
    open([SAVED]);
    pick(2);
    expect(select()).toBeNull();
    save();
    http.expectOne({ method: 'DELETE', url: MATHS }).flush(null);
    f.detectChanges();
    expect(el().textContent).toContain('Saved');
  });

  it('says so when saving fails, and can save again', () => {
    open([SAVED]);
    choose('ACME.AM5.C01');
    save();
    http.expectOne({ method: 'PUT', url: MATHS }).flush(null, { status: 503, statusText: 'Error' });
    f.detectChanges();
    expect(el().querySelector('[role=alert]')!.textContent).toContain('try again');
    expect(el().textContent).not.toContain('✓ Saved');
    save();
    http.expectOne({ method: 'PUT', url: MATHS }).flush(SAVED);
    http.expectOne({ method: 'PUT', url: `${MATHS}/current-chapter` }).flush(SAVED);
  });

  describe('with books in two subjects (#171)', () => {
    const ENGLISH = [1, 2].map((n) => chapter('NCERT', 'Test Reader', 'NCERT.TR5', n));
    const heads = () => [...el().querySelectorAll('h2')].map((h) => h.textContent!.trim());

    it('leaves out a subject with no book in the app, and shows only Maths as before', () => {
      open([SAVED]);
      expect(heads()).toEqual(['Maths']);
    });

    it('saves only the subject that was changed', () => {
      open([SAVED], undefined, ENGLISH);
      expect(heads()).toEqual(['Maths', 'English']);
      expect(radios().map((r) => r.checked)).toEqual([false, true, false, false, true]);
      pick(3);
      expect(radios().map((r) => r.checked)).toEqual([false, true, false, true, false]);
      save();
      const book = http.expectOne({ method: 'PUT', url: `${BOOKS}/ENGLISH` });
      expect(book.request.body).toEqual({ publisher: 'NCERT', book: 'Test Reader' });
      book.flush({});
      http.expectOne({ method: 'PUT', url: `${BOOKS}/ENGLISH/current-chapter` }).flush({});
      f.detectChanges();
      expect(el().textContent).toContain('✓ Saved');
    });

    it('saves again only what failed', () => {
      open([SAVED], undefined, ENGLISH);
      pick(2);
      pick(3);
      save();
      http.expectOne({ method: 'DELETE', url: MATHS }).flush(null);
      http.expectOne({ method: 'PUT', url: `${BOOKS}/ENGLISH` }).flush(null, { status: 503, statusText: 'Error' });
      f.detectChanges();
      expect(el().textContent).not.toContain('✓ Saved');
      save();
      http.expectOne({ method: 'PUT', url: `${BOOKS}/ENGLISH` }).flush({});
      http.expectOne({ method: 'PUT', url: `${BOOKS}/ENGLISH/current-chapter` }).flush({});
      f.detectChanges();
      expect(el().textContent).toContain('✓ Saved');
    });
  });

  it('goes Home for a child of another family', () => {
    open([], []);
    expect(go).toEqual(['/']);
  });
});
