import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { OidcSecurityService } from 'angular-auth-oidc-client';
import { of } from 'rxjs';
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

  it('shows a child the points bar, the Daily Mix Start and Log out', () => {
    const f = TestBed.createComponent(Home);
    f.detectChanges();
    http.expectOne('/api/v1/me').flush({ sub: 's-1', name: 'Test Student', roles: ['STUDENT'] });
    f.detectChanges();
    http.expectOne('/api/v1/me/skills').flush({ grade: 5, skills: [] });
    http.expectOne('/api/v1/me/placement').flush({ subjects: [{ subject: 'MATHS', status: 'DONE' }] });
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
