import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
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
    http.expectOne('/api/v1/me/points').flush({ today: 9, thisWeek: 120, dailyCap: 200, weeklyCap: 1000 });
    f.detectChanges();
    const el = f.nativeElement as HTMLElement;
    expect(el.textContent).toContain('Hello, Test Student!');
    expect(el.querySelector('a.start')?.getAttribute('href')).toBe('/play/mix');
    expect(el.textContent).toContain('120 / 1000'); // Grade 5 is Explorer
    expect([...el.querySelectorAll('button')].some((b) => b.textContent?.trim() === 'Log out')).toBe(true);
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
