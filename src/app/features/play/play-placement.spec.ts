import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { PracticeSession, ServedItem } from '../../core/api/practice.service';
import { PointsService } from '../../core/api/points.service';
import { SpeechService } from '../../core/speech/speech.service';
import { Play } from './play';

/** Synthetic test data only. */
const SID = '99999999-2222-4333-8444-555555555555';
const API = '/api/v1/sessions';

const num: ServedItem = {
  slot: 0, type: 'NUMBER', skillCode: 'M.MUL.FACTS.6-9', difficulty: 3, stem: { text: '7 × 8 = ?' },
};
const placement: PracticeSession = {
  id: SID, kind: 'PLACEMENT', status: 'ACTIVE', startedAt: '2026-12-17T05:00:00Z', item: num,
};

class FakeSpeech {
  readonly available = signal(true);
  readonly speaking = signal(false);
  speak() {}
  prime() {}
  stop() {}
}

describe('Play: placement (#38)', () => {
  let f: ComponentFixture<Play>;
  let http: HttpTestingController;
  let go: string[];
  const el = () => f.nativeElement as HTMLElement;
  const tap = (text: string) => {
    const b = [...el().querySelectorAll('button')].find((x) => x.textContent?.trim() === text);
    if (!b) throw new Error(`no button "${text}" in: ${el().textContent}`);
    b.click();
    f.detectChanges();
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [Play],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([]),
        { provide: SpeechService, useValue: new FakeSpeech() },
        { provide: PointsService, useValue: { points: signal(null), refresh() {} } }],
    });
    http = TestBed.inject(HttpTestingController);
    go = [];
    const router = TestBed.inject(Router);
    router.navigateByUrl = (url) => {
      go.push(String(url));
      return Promise.resolve(true);
    };
    f = TestBed.createComponent(Play);
    f.componentRef.setInput('subject', 'MATHS');
    f.detectChanges();
    http.expectOne('/api/v1/me/skills').flush({ grade: 5, skills: [] });
    f.detectChanges();
  });

  afterEach(() => {
    http.verify();
    delete document.documentElement.dataset['band'];
  });

  it('starts through POST /placement, then plays and ends at the placement screen with no summary', () => {
    const start = http.expectOne('/api/v1/placement');
    expect(start.request.body).toEqual({ subject: 'MATHS' });
    start.flush(placement);
    f.detectChanges();
    expect(el().textContent).toContain('7 × 8 = ?');
    tap('5');
    tap('6');
    tap('Check');
    http.expectOne(`${API}/${SID}/attempts`).flush({
      attemptId: 'x', slot: 0, correct: true, hintUsed: false, pointsAwarded: 0, errorTag: null,
      feedback: { hint: 'h', explanation: 'e', correctAnswer: '56' },
    });
    f.detectChanges();
    tap('Next');
    http.expectOne(`${API}/${SID}/next`).flush(null, { status: 204, statusText: 'No Content' });
    // Placement is done on the server (204), so its session is closed; no summary is shown.
    http.expectOne(`${API}/${SID}/finish`).flush({
      id: SID, kind: 'PLACEMENT', bonusPoints: 0, status: 'FINISHED', startedAt: placement.startedAt,
      attempts: 1, correct: 1, pointsAwarded: 0,
    });
    f.detectChanges();
    expect(go).toEqual(['/placement']);
    expect(el().querySelector('app-summary')).toBeNull();
  });

  it('Stop leaves the placement unfinished so it can be resumed', () => {
    http.expectOne('/api/v1/placement').flush(placement);
    f.detectChanges();
    tap('Stop');
    http.expectNone(`${API}/${SID}/finish`);
    expect(go).toEqual(['/placement']);
  });

  it('a placement that starts with no item is not finished by the client', () => {
    http.expectOne('/api/v1/placement').flush({ ...placement, item: null });
    f.detectChanges();
    http.expectNone(`${API}/${SID}/finish`);
    expect(go).toEqual(['/placement']);
  });

  it('a subject already done (409) goes back to the placement screen', () => {
    http.expectOne('/api/v1/placement').flush(null, { status: 409, statusText: 'Conflict' });
    f.detectChanges();
    expect(go).toEqual(['/placement']);
    expect(el().querySelector('[role="alert"]')).toBeNull();
  });
});
