import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { Topics } from './topics';

/** Synthetic data only. */
const CATALOG = { grade: 5, skills: [
  { code: 'M.ONE', title: 'Skill one', subject: 'MATHS', grade: 5 },
  { code: 'E.TWO', title: 'Skill two', subject: 'ENGLISH', grade: 4 },
] };

describe('All topics (#142)', () => {
  let http: HttpTestingController;
  let go: string[];

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])] });
    http = TestBed.inject(HttpTestingController);
    go = [];
    TestBed.inject(Router).navigateByUrl = (url) => { go.push(String(url)); return Promise.resolve(true); };
  });
  afterEach(() => {
    http.verify();
    delete document.documentElement.dataset['band'];
  });

  const open = () => {
    const f = TestBed.createComponent(Topics);
    f.detectChanges();
    return f;
  };
  const rows = (el: HTMLElement) => [...el.querySelectorAll('li')].map((li) => li.textContent!.replace(/\s+/g, ' ').trim());

  it('lists every skill with its badge, in the child\'s grade band', () => {
    const f = open();
    http.expectOne('/api/v1/me/skills').flush(CATALOG);
    http.expectOne('/api/v1/me/mastery').flush({ skills: [{ skillCode: 'E.TWO', mastery: 80, state: 'DUE', atoms: [] }] });
    f.detectChanges();
    const [one, two] = rows(f.nativeElement);
    expect(one).toContain('Skill one');
    expect(one).not.toContain('Due');
    expect(two).toContain('Due');
    expect(f.nativeElement.querySelector('li a').getAttribute('href')).toBe('/topic/M.ONE'); // docs#190
    expect(document.documentElement.dataset['band']).toBe('explorer');
  });

  it('shows the list without badges when mastery cannot be read', () => {
    const f = open();
    http.expectOne('/api/v1/me/skills').flush(CATALOG);
    http.expectOne('/api/v1/me/mastery').flush(null, { status: 500, statusText: 'Error' });
    f.detectChanges();
    expect(rows(f.nativeElement)).toHaveLength(2);
  });

  it('offers Try again when the list does not load', () => {
    const f = open();
    http.expectOne('/api/v1/me/skills').flush(null, { status: 500, statusText: 'Error' });
    f.detectChanges();
    f.nativeElement.querySelector('button').click();
    http.expectOne('/api/v1/me/skills').flush(CATALOG);
    http.expectOne('/api/v1/me/mastery').flush({ skills: [] });
    f.detectChanges();
    expect(rows(f.nativeElement)).toHaveLength(2);
  });

  it('sends anyone who is not a child Home', () => {
    open();
    http.expectOne('/api/v1/me/skills').flush(null, { status: 403, statusText: 'Forbidden' });
    expect(go).toEqual(['/']);
  });
});
