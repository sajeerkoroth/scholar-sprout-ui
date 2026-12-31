import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { OidcSecurityService } from 'angular-auth-oidc-client';
import { of } from 'rxjs';
import { MenuService } from '../../core/menu/menu.service';
import { ParentHome } from './parent-home';

/** Synthetic data only. */
const BOOK = { subject: 'MATHS', publisher: 'NCERT', book: 'Test Book', currentChapter: { code: 'C2', number: 2, title: 'Fractions' } };
const chapter = (n: number, extra: object = {}) => ({
  code: `C${n}`, publisher: 'NCERT', book: 'Test Book', number: n, title: `Chapter ${n}`, outcomes: [], progress: 40,
  skillsMastered: 1, skillsInApp: 3, notInApp: [], ...extra,
});
const season = (status = 'ACTIVE', subject: object = {}) => ({
  id: `s-${status}`, name: `${status} season`, status,
  subjects: [{ subject: 'MATHS', examDate: '2099-01-10', chapters: [chapter(1)], ...subject }],
});

describe("A parent's Home (#150)", () => {
  let http: HttpTestingController;
  let f: ComponentFixture<ParentHome>;
  const el = () => f.nativeElement as HTMLElement;
  const card = (name: string) => el().querySelector<HTMLElement>(`.${name}`)!;
  const click = (b: Element) => { (b as HTMLElement).click(); f.detectChanges(); };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([]),
        { provide: OidcSecurityService, useValue: { isAuthenticated$: of({ isAuthenticated: true }) } }],
    });
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => {
    http.verify();
    delete document.documentElement.dataset['role'];
  });

  const open = (...ids: string[]) => {
    f = TestBed.createComponent(ParentHome);
    f.componentRef.setInput('children', ids.map((id, i) => ({ id, grade: i ? 2 : 5 })));
    f.detectChanges();
  };
  /** A null body is a failed read. */
  const flush = (url: string, body: object | null) =>
    http.expectOne(url).flush(body, body ? {} : { status: 500, statusText: 'Error' });
  const answer = ({ id = 'c-1', books = [] as object[] | null, seasons = [] as object[] | null, examMode = false, skills = true } = {}) => {
    flush(`/api/v1/children/${id}/books`, books);
    flush(`/api/v1/children/${id}/exam-seasons`, seasons && { examMode, seasons });
    flush(`/api/v1/children/${id}/skills`, skills ? { grade: 5, skills: [] } : null);
    f.detectChanges();
  };

  it('opens an only child without asking, and shows a label instead of buttons', () => {
    open('c-1');
    answer();
    expect(el().querySelector('.kids')).toBeNull();
    expect(card('kid').textContent).toContain('Grade 5 child');
    expect(TestBed.inject(MenuService).child()).toBe('c-1');
  });

  it('asks which child when there are several, and remembers the answer', () => {
    open('c-1', 'c-2');
    expect(el().querySelector('.selected')).toBeNull();
    expect(el().querySelector('.layout')).toBeNull();
    click(el().querySelectorAll('.kids button')[1]);
    answer({ id: 'c-2' });
    open('c-1', 'c-2');
    answer({ id: 'c-2' });
    expect(card('selected').textContent).toContain('Grade 2 child');
  });

  it('forgets a child that is not one of theirs', () => {
    TestBed.inject(MenuService).child.set('c-9');
    open('c-1', 'c-2');
    expect(TestBed.inject(MenuService).child()).toBeNull();
  });

  it('drops a late answer about the child looked at before', () => {
    open('c-1', 'c-2');
    const [one, two] = el().querySelectorAll('.kids button');
    click(one);
    click(two);
    answer({ id: 'c-2' });
    answer({ id: 'c-1', books: [BOOK], seasons: [season()] });
    expect(card('book').textContent).toContain('Which textbook does the school use?');
    expect(card('exam').textContent).toContain('No exam season yet');
  });

  it('shows the book with the class chapter, and links to the School book page', () => {
    open('c-1');
    answer({ books: [BOOK] });
    expect(card('book').textContent).toContain('Maths (Test Book)');
    expect(card('book').querySelectorAll('a')).toHaveLength(1);
    expect(card('book').textContent).toContain('2. Fractions');
    expect(card('book').querySelector('a')!.getAttribute('href')).toBe('/book/c-1');
  });

  it('shows the season with exam mode, behind beside the date, and a label per chapter', () => {
    open('c-1');
    answer({ examMode: true, seasons: [season('ACTIVE', { behind: true, chapters: [
      chapter(1, { readyAt: '2026-12-01T00:00:00Z' }), chapter(2, { notReady: true }), chapter(3), chapter(4, { progress: undefined })] })] });
    expect(card('exam').textContent).toContain('ACTIVE season');
    expect(card('exam').textContent).toContain('Exam mode on');
    expect(card('date').textContent).toContain('Behind');
    const rows = [...el().querySelectorAll('app-chapter-readiness')];
    expect(rows.map((r) => r.querySelector('app-status-label')?.textContent ?? null)).toEqual(['Chapter ready', 'Not ready', null, null]);
    expect(rows.map((r) => !!r.querySelector('[role=progressbar]'))).toEqual([true, true, true, false]);
    expect(card('exam').querySelector('a.button')!.getAttribute('href')).toBe('/exam/c-1');
  });

  it('shows a finished season without exam mode, and offers a new one when all are archived', () => {
    open('c-1');
    answer({ seasons: [season('FINISHED'), season('ARCHIVED')] });
    expect(card('exam').textContent).toContain('The exams are over.');
    expect(card('exam').textContent).not.toContain('Exam mode');
    open('c-1');
    answer({ seasons: [season('ARCHIVED')] });
    expect(card('exam').querySelector('a.button')!.getAttribute('href')).toBe('/exam/c-1/setup');
  });

  it('lists the book of each subject, and still asks for the Maths one (#171)', () => {
    open('c-1');
    answer({ books: [{ ...BOOK, subject: 'ENGLISH', book: 'Test Reader' }] });
    expect([...card('book').querySelectorAll('.text')].map((t) => t.textContent!.replace(/\s+/g, ' ').trim()))
      .toEqual(['MathsWhich textbook does the school use?', 'English (Test Reader) 2. Fractions']);
  });

  it.each([['book', 'books'], ['exam', 'seasons'], ['skills', 'skills']])
  ('says so when %s cannot be read, keeps the other cards and tries again', (name, part) => {
    open('c-1');
    answer({ books: [BOOK], seasons: [season()], [part]: part === 'skills' ? false : null });
    expect(el().querySelectorAll('[role=alert]')).toHaveLength(1);
    click(card(name).querySelector('button')!);
    const url = `/api/v1/children/c-1/${part === 'seasons' ? 'exam-seasons' : part}`;
    flush(url, part === 'books' ? [BOOK] : part === 'seasons' ? { examMode: false, seasons: [season()] } : { grade: 5, skills: [] });
    f.detectChanges();
    expect(el().querySelector('[role=alert]')).toBeNull();
  });
});
