import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AttemptResult, PracticeSession, ServedItem } from '../../core/api/practice.service';
import { SpeechService } from '../../core/speech/speech.service';
import { Play } from './play';

/** Synthetic test data only. */
const SID = '11111111-2222-4333-8444-555555555555';
const API = '/api/v1/sessions';

const mcq: ServedItem = {
  slot: 0, type: 'MCQ', skillCode: 'E.SPELL.AI_AY', difficulty: 1,
  stem: { text: 'Which spelling is right?' },
  options: [{ id: 'a', text: 'trayn' }, { id: 'b', text: 'train' }],
};
const num: ServedItem = {
  slot: 1, type: 'NUMBER', skillCode: 'M.MUL.FACTS.6-9', difficulty: 1,
  stem: { text: '6 × 7 = ?', media: { url: '/api/v1/media/abc', alt: '6 rows of 7 dots', mime: 'image/svg+xml' } },
};
const dict: ServedItem = {
  slot: 2, type: 'DICTATION', skillCode: 'E.SPELL.AI_AY', difficulty: 4,
  stem: { text: 'Listen and spell the word.' }, speak: 'rain',
};
const mix: PracticeSession = {
  id: SID, kind: 'DAILY_MIX', skills: ['E.SPELL.AI_AY', 'M.MUL.FACTS.6-9'], itemCount: 3, status: 'ACTIVE',
  startedAt: '2026-12-17T05:00:00Z', item: mcq,
};
const result = (slot: number, correct: boolean, points: number): AttemptResult => ({
  attemptId: 'x', slot, correct, hintUsed: false, pointsAwarded: points,
  errorTag: correct ? null : 'UNCLASSIFIED',
  feedback: { hint: 'Listen for the long a.', explanation: 'Rain has ai in the middle.', correctAnswer: 'rain' },
});

class FakeSpeech {
  readonly available = signal(true);
  readonly speaking = signal(false);
  spoken: string[] = [];
  speak(t: string) { this.spoken.push(t); }
  prime() {}
  stop() {}
}

describe('Play (S7–S9)', () => {
  let f: ComponentFixture<Play>;
  let http: HttpTestingController;
  let speech: FakeSpeech;
  const el = () => f.nativeElement as HTMLElement;
  const tap = (text: string) => {
    const b = [...el().querySelectorAll('button')].find((x) => x.textContent?.trim() === text);
    if (!b) throw new Error(`no button "${text}" in: ${el().textContent}`);
    b.click();
    f.detectChanges();
  };

  beforeEach(async () => {
    speech = new FakeSpeech();
    await TestBed.configureTestingModule({
      imports: [Play],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([]),
        { provide: SpeechService, useValue: speech }],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    f = TestBed.createComponent(Play);
    f.detectChanges();
  });

  afterEach(() => http.verify());

  it('plays a Daily Mix through MCQ, NUMBER and DICTATION and shows the server summary', async () => {
    const start = http.expectOne(API);
    expect(start.request.body).toEqual({ kind: 'DAILY_MIX' });
    start.flush(mix);
    f.detectChanges();
    expect(el().querySelectorAll('.dots li')).toHaveLength(3);

    // MCQ: Check is off until a choice is made; the raw option id goes to the server.
    const check = () => [...el().querySelectorAll('button')].find((b) => b.textContent?.trim() === 'Check')!;
    expect(check().disabled).toBe(true);
    tap('train');
    tap('Check');
    const a1 = http.expectOne(`${API}/${SID}/attempts`);
    expect(a1.request.body).toMatchObject({ slot: 0, response: 'b' });
    expect(a1.request.body.attemptId).toMatch(/^[0-9a-f-]{36}$/);
    a1.flush(result(0, true, 3));
    f.detectChanges();
    expect(el().textContent).toContain('+3 points');
    // The next item is fetched only on Next: /next starts the server's answer timer.
    http.expectNone(`${API}/${SID}/next`);
    tap('Next');
    http.expectOne(`${API}/${SID}/next`).flush(num);
    f.detectChanges();

    // NUMBER: keypad, image with alt text; a wrong answer shows the clue, then the explanation.
    expect(el().querySelector('img')?.getAttribute('alt')).toBe('6 rows of 7 dots');
    tap('4');
    tap('8');
    tap('Check');
    const a2 = http.expectOne(`${API}/${SID}/attempts`);
    expect(a2.request.body).toMatchObject({ slot: 1, response: '48' });
    a2.flush({ ...result(1, false, 0), feedback: { hint: 'Count one row.', explanation: '6 × 7 = 42.', correctAnswer: '42' } });
    f.detectChanges();
    expect(el().textContent).toContain('Count one row.');
    expect(el().textContent).not.toContain('6 × 7 = 42.');
    tap('Why?');
    expect(el().textContent).toContain('6 × 7 = 42.');
    expect(el().textContent).toContain('The answer is 42');
    tap('Next');
    http.expectOne(`${API}/${SID}/next`).flush(dict);
    f.detectChanges();

    // DICTATION: the word is read aloud and never appears as text, not even after a wrong answer.
    expect(speech.spoken).toContain('rain');
    expect(el().textContent).not.toMatch(/rain/i);
    for (const k of ['r', 'a', 'y', 'n']) tap(k);
    tap('Check');
    const a3 = http.expectOne(`${API}/${SID}/attempts`);
    expect(a3.request.body).toMatchObject({ slot: 2, response: 'rayn' });
    a3.flush(result(2, false, 0));
    f.detectChanges();
    tap('Why?');
    expect(el().textContent).not.toMatch(/rain/i);
    tap('🔊 Hear why');
    expect(speech.spoken).toContain('Rain has ai in the middle.');

    // 204: the Mix is done, so the player finishes it and shows the server's totals.
    tap('Next');
    http.expectOne(`${API}/${SID}/next`).flush(null, { status: 204, statusText: 'No Content' });
    http.expectOne(`${API}/${SID}/finish`).flush({
      id: SID, kind: 'DAILY_MIX', itemCount: 3, complete: true, bonusPoints: 30, status: 'FINISHED',
      startedAt: mix.startedAt, finishedAt: '2026-12-17T05:10:00Z', attempts: 3, correct: 1, pointsAwarded: 3,
    });
    f.detectChanges();
    expect(el().textContent).toContain('Daily Mix done!');
    expect(el().querySelector('.pts strong')?.textContent).toBe('33');
    expect(el().textContent).toContain('30-point Daily Mix bonus');
    expect(el().textContent).toContain('3 questions done');

    tap('One more');
    expect(http.expectOne(API).request.body).toEqual({ kind: 'DAILY_MIX' });
  });

  it('asks the server for a hint and keeps the same attemptId when an answer must be retried', () => {
    http.expectOne(API).flush({ ...mix, item: mcq });
    f.detectChanges();
    tap('💡 Hint');
    http.expectOne(`${API}/${SID}/hint`).flush({ slot: 0, hint: 'Long a in the middle.' });
    f.detectChanges();
    expect(el().textContent).toContain('Long a in the middle.');

    tap('train');
    tap('Check');
    const first = http.expectOne(`${API}/${SID}/attempts`);
    const id = first.request.body.attemptId;
    first.error(new ProgressEvent('offline'), { status: 0 });
    f.detectChanges();
    expect(el().textContent).toContain('No connection');
    tap('Try again');
    tap('Check');
    const again = http.expectOne(`${API}/${SID}/attempts`);
    expect(again.request.body.attemptId).toBe(id);
    again.flush(result(0, true, 1));
  });

  it('shows a clear message, not the word, when speech is unavailable', async () => {
    speech.available.set(false);
    http.expectOne(API).flush({ ...mix, item: dict });
    f.detectChanges();
    expect(el().textContent).toContain('this listening question cannot play');
    expect(el().textContent).not.toMatch(/rain/i);
  });

  it('Stop finishes early; One more starts a one-skill session from the route code', () => {
    http.expectOne(API).flush({ ...mix, item: mcq });
    f.componentRef.setInput('code', 'M.MUL.FACTS.6-9');
    f.detectChanges();
    tap('Stop');
    http.expectOne(`${API}/${SID}/finish`).flush({
      id: SID, kind: 'DAILY_MIX', bonusPoints: 0, status: 'FINISHED', startedAt: mix.startedAt,
      attempts: 0, correct: 0, pointsAwarded: 0,
    });
    f.detectChanges();
    tap('One more');
    expect(http.expectOne(API).request.body).toEqual({ kind: 'SKILL', skillCode: 'M.MUL.FACTS.6-9' });
  });
});
