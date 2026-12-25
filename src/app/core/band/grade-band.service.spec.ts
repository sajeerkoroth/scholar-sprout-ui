import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { bandForGrade, GradeBandService } from './grade-band.service';

describe('GradeBandService', () => {
  let http: HttpTestingController;
  let svc: GradeBandService;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    http = TestBed.inject(HttpTestingController);
    svc = TestBed.inject(GradeBandService);
  });

  afterEach(() => {
    http.verify();
    delete document.documentElement.dataset['band'];
  });

  it('maps grades 0–3 to Junior and 4 and up to Explorer', () => {
    expect([0, 1, 2, 3].map(bandForGrade)).toEqual(['junior', 'junior', 'junior', 'junior']);
    expect([4, 5, 6].map(bandForGrade)).toEqual(['explorer', 'explorer', 'explorer']);
  });

  it('Explorer: sets data-band, allows typing and timers, does not read every question', () => {
    svc.load().subscribe();
    http.expectOne('/api/v1/me/skills').flush({ grade: 5, skills: [] });
    expect(document.documentElement.dataset['band']).toBe('explorer');
    expect(svc.allowTyping()).toBe(true);
    expect(svc.showTimers()).toBe(true);
    expect(svc.readEveryQuestion()).toBe(false);
  });

  it('Junior: no typing, timers hidden, every question read aloud; the grade is read once', () => {
    svc.load().subscribe();
    http.expectOne('/api/v1/me/skills').flush({ grade: 2, skills: [] });
    svc.load().subscribe();
    http.expectNone('/api/v1/me/skills');
    expect(document.documentElement.dataset['band']).toBe('junior');
    expect(svc.allowTyping()).toBe(false);
    expect(svc.showTimers()).toBe(false);
    expect(svc.readEveryQuestion()).toBe(true);
  });

  it('a failed read keeps a band that is already known', () => {
    svc.load().subscribe();
    svc.set('explorer');
    http.expectOne('/api/v1/me/skills').flush(null, { status: 500, statusText: 'Error' });
    expect(svc.band()).toBe('explorer');
  });

  it('a failed read gives Junior and asks again next time', () => {
    let got = '';
    svc.load().subscribe((b) => (got = b));
    http.expectOne('/api/v1/me/skills').flush(null, { status: 500, statusText: 'Error' });
    expect(got).toBe('junior');
    svc.load().subscribe();
    http.expectOne('/api/v1/me/skills').flush({ grade: 5, skills: [] });
    expect(svc.band()).toBe('explorer');
  });
});
