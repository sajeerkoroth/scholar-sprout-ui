import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { OidcSecurityService } from 'angular-auth-oidc-client';
import { BehaviorSubject, of } from 'rxjs';
import { App } from './app';
import { routes } from './app.routes';
import { MenuService } from './core/menu/menu.service';

@Component({ template: '' })
class Page {}

/** The app's own paths and menu keys, with empty pages. */
const PAGES = routes.map((r) => (r.loadComponent ? { path: r.path, data: r.data, component: Page } : r));

describe('App shell and menu (#142)', () => {
  let http: HttpTestingController;
  let f: ComponentFixture<App>;
  let loggedOut = 0;
  const signedIn = new BehaviorSubject({ isAuthenticated: true });

  beforeEach(() => {
    loggedOut = 0;
    signedIn.next({ isAuthenticated: true });
    TestBed.configureTestingModule({
      imports: [App],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter(PAGES),
        { provide: OidcSecurityService, useValue: { isAuthenticated$: signedIn, logoff: () => { loggedOut++; return of(null); } } }],
    });
    http = TestBed.inject(HttpTestingController);
    f = TestBed.createComponent(App);
  });
  afterEach(() => {
    http.verify();
    delete document.documentElement.dataset['band'];
    delete document.documentElement.dataset['role'];
    sessionStorage.clear();
  });

  const go = async (url: string) => {
    await TestBed.inject(Router).navigateByUrl(url);
    f.detectChanges();
  };
  const me = (role: string) => http.expectOne('/api/v1/me').flush({ sub: 'x', roles: [role] });
  const lessons = (topics: object[] = []) => http.expectOne('/api/v1/me/lessons/SCIENCE').flush({ topics });
  /** The English lessons and skills (docs#209); none unless given. */
  const english = (skills: object[] = []) => {
    http.expectOne('/api/v1/me/lessons/ENGLISH').flush({ topics: [] });
    http.expectOne('/api/v1/me/mastery').flush({ skills });
  };
  /** The reading stories (docs#179); none unless given. */
  const stories = (passages: object[] = []) => http.expectOne('/api/v1/me/passages').flush({ passages });
  const child = (grade: number, books: object[] = [{ subject: 'MATHS', publisher: 'NCERT', book: 'Test Book' }], topics: object[] = [], passages: object[] = [], skills: object[] = []) => {
    me('STUDENT');
    lessons(topics);
    english(skills);
    stories(passages);
    http.expectOne('/api/v1/me/books').flush(books);
    http.expectOne('/api/v1/me/skills').flush({ grade, skills: [] });
    f.detectChanges();
  };
  const el = () => f.nativeElement as HTMLElement;
  const items = () => [...el().querySelectorAll('nav li')].map((li) => li.textContent!.trim());
  const current = () => {
    const a = el().querySelector('nav .on');
    return a && `${a.textContent!.trim()} ${a.getAttribute('aria-current')}`;
  };

  it('gives Explorer Home, Maths, All topics and Log out, and marks the page on screen', async () => {
    await go('/');
    child(5);
    expect(items()).toEqual(['Home', 'Maths', 'All topics', 'Log out']);
    expect(el().classList).toContain('side');
    expect(current()).toBe('Home page');
    await go('/topics');
    expect(current()).toBe('All topics page');
    await go('/my-book');
    expect(TestBed.inject(Router).url).toBe('/my-book/maths');
    expect(current()).toBe('Maths page');
    await go('/chapter/NCERT.TB5.C01');
    expect(current()).toBe('Maths true');
    el().querySelector<HTMLElement>('nav button')!.click();
    expect(loggedOut).toBe(1);
  });

  it('gives Junior the large top menu without All topics', async () => {
    await go('/');
    child(2);
    expect(items()).toEqual(['Home', 'Maths', 'Log out']);
    expect(el().querySelector('nav')!.classList).toContain('large');
    expect(el().classList).not.toContain('side');
  });

  it('has an item for each subject with a book, and marks the one on screen (#171)', async () => {
    await go('/');
    child(2, ['SCIENCE', 'MATHS', 'ENGLISH'].map((subject) => ({ subject, publisher: 'NCERT', book: 'Test Book' })));
    expect(items()).toEqual(['Home', 'Maths', 'English', 'Science', 'Log out']);
    await go('/my-book/english');
    expect(current()).toBe('English true');
    await go('/chapter/NCERT.TE2.C01');
    expect(current()).toBe('English true');
    await go('/');
    await go('/chapter/NCERT.TW2.C01'); // its page says the subject once it has read the books
    expect(current()).toBeNull();
    expect(el().querySelector('nav')).not.toBeNull();
    TestBed.inject(MenuService).subject.set('SCIENCE');
    f.detectChanges();
    expect(current()).toBe('Science true');
  });

  it('has English for a child with a story, a book or a skill to practise, and marks it on the stories (#209)', async () => {
    await go('/stories');
    child(2, [], [], [{ code: 'E.PASSAGE.A' }]);
    expect(items()).toEqual(['Home', 'English', 'Log out']);
    expect(current()).toBe('English true');
    await go('/english');
    expect(current()).toBe('English page');
  });

  it.each([[true, ['Home', 'English', 'All topics', 'Log out']], [false, ['Home', 'All topics', 'Log out']]])(
    'has English without a book, a lesson or a story only when a skill can be practised: %s (#209)', async (playable, menu) => {
      await go('/');
      child(5, [], [], [], [{ skillCode: 'E.GRAM.ONE', playable }, { skillCode: 'M.ONE', playable: true }]);
      expect(items()).toEqual(menu);
    });

  it('hides Maths without a Maths book', async () => {
    await go('/');
    child(5, []);
    expect(items()).toEqual(['Home', 'All topics', 'Log out']);
  });

  it('has an item for a subject with lessons and no book, and opens the lessons (#181)', async () => {
    const href = () => [...el().querySelectorAll('nav a')].find((a) => a.textContent!.includes('Science'))?.getAttribute('href');
    await go('/lessons/science');
    child(5, [], [{ skillCode: 'S.ONE', title: 'Water', lessons: [] }]);
    expect(items()).toEqual(['Home', 'Science', 'All topics', 'Log out']);
    expect(current()).toBe('Science page');
    expect(href()).toBe('/lessons/science');
  });

  it('keeps Science when the English lessons cannot be read, and asks again on the next page (#209)', async () => {
    const answer = (status: number) => {
      me('STUDENT');
      lessons([{ skillCode: 'S.ONE', title: 'Water', lessons: [] }]);
      http.expectOne('/api/v1/me/lessons/ENGLISH').flush(status === 200 ? { topics: [{ skillCode: 'E.ONE', title: 'ABC', lessons: [] }] } : null, { status, statusText: 'x' });
      http.expectOne('/api/v1/me/mastery').flush({ skills: [] });
      stories();
      http.expectOne('/api/v1/me/books').flush([]);
      http.match('/api/v1/me/skills').forEach((r) => r.flush({ grade: 2, skills: [] }));
      f.detectChanges();
    };
    await go('/');
    answer(500);
    expect(items()).toEqual(['Home', 'Science', 'Log out']);
    await go('/lessons/science');
    answer(200);
    expect(items()).toEqual(['Home', 'English', 'Science', 'Log out']);
  });

  it('shows the menu without lessons when the API does not know them (#181)', async () => {
    await go('/');
    me('STUDENT');
    english();
    http.expectOne('/api/v1/me/lessons/SCIENCE').flush(null, { status: 404, statusText: 'Not found' });
    http.expectOne('/api/v1/me/passages').flush(null, { status: 404, statusText: 'Not found' });
    http.expectOne('/api/v1/me/books').flush([{ subject: 'SCIENCE', publisher: 'NCERT', book: 'Test Book' }]);
    http.expectOne('/api/v1/me/skills').flush({ grade: 5, skills: [] });
    f.detectChanges();
    expect(el().querySelectorAll('nav a')[1].getAttribute('href')).toBe('/my-book/science');
  });

  it('gives a parent School book, Exam prep and Rewards for the child in the address, and keeps them on Home', async () => {
    await go('/exam/c-1/setup');
    me('PARENT');
    f.detectChanges();
    expect(items()).toEqual(['Home', 'School book', 'Exam prep', 'Rewards', 'Log out']);
    expect(current()).toBe('Exam prep true');
    await go('/');
    expect([...el().querySelectorAll('nav a')].map((a) => a.getAttribute('href'))).toEqual(['/', '/book/c-1', '/exam/c-1', '/rewards/c-1']);
  });

  it('gives a parent the parents\' look at once on their own pages, and never a grade band (#150)', async () => {
    const look = document.documentElement.dataset;
    await go('/exam/c-1');
    expect(look['role']).toBe('parent');
    me('PARENT');
    await go('/');
    expect(look['role']).toBe('parent');
    expect(look['band']).toBeUndefined();
    signedIn.next({ isAuthenticated: false });
    f.detectChanges();
    expect(look['role']).toBeUndefined();
  });

  it('keeps the look on a parent page when the role cannot be read (#150)', async () => {
    await go('/book/c-1');
    http.expectOne('/api/v1/me').flush(null, { status: 500, statusText: 'Error' });
    f.detectChanges();
    expect(document.documentElement.dataset['role']).toBe('parent');
  });

  it.each(['STUDENT', 'ADMIN'])('does not give %s the parents\' look (#150)', async (role) => {
    await go('/');
    if (role === 'STUDENT') child(5);
    else me(role);
    f.detectChanges();
    expect(document.documentElement.dataset['role']).toBeUndefined();
  });

  it('gives a parent with no child picked, and an admin, only Home and Log out', async () => {
    await go('/');
    me('PARENT');
    f.detectChanges();
    expect(items()).toEqual(['Home', 'Log out']);
  });

  it.each(['/play/mix', '/play/exam', '/play/skill/M.ONE', '/play/chapter/C', '/play/chapter/C/advanced', '/play/mission/M',
    '/play/placement/MATHS', '/mission/M', '/placement',
    '/story/E.PASSAGE.A/1', '/play/passage/E.PASSAGE.A/1'])('has no menu on %s', async (url) => {
    await go(url);
    expect(el().querySelector('nav')).toBeNull();
    expect(el().classList).not.toContain('menu');
  });

  it('has no menu when signed out', async () => {
    signedIn.next({ isAuthenticated: false });
    await go('/');
    expect(el().querySelector('nav')).toBeNull();
  });

  it('asks for the book again on the next page when it could not be read', async () => {
    await go('/');
    me('STUDENT');
    lessons();
    english();
    stories();
    http.expectOne('/api/v1/me/books').flush(null, { status: 500, statusText: 'Error' });
    http.expectOne('/api/v1/me/skills').flush({ grade: 5, skills: [] });
    f.detectChanges();
    expect(items()).toEqual(['Home', 'All topics', 'Log out']);
    await go('/topics');
    me('STUDENT');
    lessons();
    english();
    stories();
    http.expectOne('/api/v1/me/books').flush([{ subject: 'MATHS', publisher: 'NCERT', book: 'Test Book' }]);
    f.detectChanges();
    expect(items()).toContain('Maths');
  });

  it('shows Log out when the server does not answer', async () => {
    vi.useFakeTimers();
    try {
      await go('/');
      expect(items()).toEqual([]);
      vi.advanceTimersByTime(8000);
      f.detectChanges();
      expect(items()).toEqual(['Home', 'Log out']);
      expect(http.expectOne('/api/v1/me').cancelled).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });

  it('still offers Home and Log out when the reads fail, and tries again on the next page', async () => {
    await go('/');
    http.expectOne('/api/v1/me').flush(null, { status: 500, statusText: 'Error' });
    f.detectChanges();
    expect(items()).toEqual(['Home', 'Log out']);
    await go('/topics');
    child(5);
    expect(items()).toHaveLength(4);
  });

  it('brings a parent back to the page that asked for the password, unless that was long ago (#159)', async () => {
    const back = async (at: number) => {
      sessionStorage.setItem('ss-return', JSON.stringify({ url: '/rewards/kid-1', at }));
      signedIn.next({ isAuthenticated: false });
      f.detectChanges();
      signedIn.next({ isAuthenticated: true });
      f.detectChanges();
      await f.whenStable();
      expect(sessionStorage.getItem('ss-return')).toBeNull();
      return TestBed.inject(Router).url;
    };
    expect(await back(Date.now() - 11 * 60_000)).toBe('/');
    expect(await back(Date.now() - 60_000)).toBe('/rewards/kid-1');
    http.match(() => true);
  });
});
