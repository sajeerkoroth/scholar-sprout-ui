import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { AttemptResult, PracticeSession, ServedItem } from '../../core/api/practice.service';
import { PointsService } from '../../core/api/points.service';
import { SpeechService } from '../../core/speech/speech.service';
import { Play } from './play';

/** Synthetic test data only. */
const SID = '11111111-2222-4333-8444-555555555555';
const API = '/api/v1/sessions';
const SKILLS = '/api/v1/me/skills';
const GRADE_5 = 5; // Explorer
const GRADE_2 = 2; // Junior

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

/** The points bar's reads of GET /me/points are counted here; points-bar.spec.ts tests the bar itself. */
class FakePoints {
  readonly points = signal(null);
  refreshes = 0;
  refresh() { this.refreshes++; }
}

describe('Play (S7–S9)', () => {
  let f: ComponentFixture<Play>;
  let points: FakePoints;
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
    points = new FakePoints();
    await TestBed.configureTestingModule({
      imports: [Play],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([]),
        { provide: SpeechService, useValue: speech }, { provide: PointsService, useValue: points }],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    f = TestBed.createComponent(Play);
    f.detectChanges();
  });

  afterEach(() => {
    http.verify();
    delete document.documentElement.dataset['band'];
  });

  /** The player reads the child's grade (GET /me/skills) before it starts a session. */
  const grade = (g: number) => {
    http.expectOne(SKILLS).flush({ grade: g, skills: [] });
    f.detectChanges();
  };

  /** A resumed session asks for its earlier answers (docs#138); here there are none to show. */
  const noEarlier = () => http.expectOne({ method: 'GET', url: `${API}/${SID}/attempts` }).flush([]);

  it('shows a drawn diagram as an image with its alt text, never as markup (docs#61)', () => {
    grade(GRADE_5);
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 80" role="img"><title>½</title>'
      + '<rect x="10" y="20" width="150" height="40" fill="#2a9d8f"/></svg>';
    const alt = 'A strip cut into 2 equal parts, with 1 part shaded.';
    http.expectOne(API).flush({ ...mix, item: { ...mcq, stem: { text: 'What part is shaded?', diagram: { svg, alt } } } });
    f.detectChanges();
    const img = el().querySelector<HTMLImageElement>('img.diagram')!;
    expect(img.getAttribute('alt')).toBe(alt);
    expect(img.getAttribute('src')).toMatch(/^data:image\/svg\+xml;base64,/);
    expect(el().querySelector('.stem svg, .stem rect')).toBeNull();
  });

  it('plays a Daily Mix through MCQ, NUMBER and DICTATION and shows the server summary', async () => {
    grade(GRADE_5);
    const start = http.expectOne(API);
    expect(start.request.body).toEqual({ kind: 'DAILY_MIX' });
    start.flush(mix);
    f.detectChanges();
    expect(el().querySelectorAll('.dots button')).toHaveLength(3);

    // MCQ: Check is off until a choice is made; the raw option id goes to the server.
    const check = () => [...el().querySelectorAll('button')].find((b) => b.textContent?.trim() === 'Check')!;
    expect(check().disabled).toBe(true);
    tap('train');
    const chosen = el().querySelector('[aria-checked=true]')!;
    expect(chosen.textContent).toContain('train');
    expect(chosen.querySelector('.tick')).not.toBeNull(); // not shown by colour alone
    expect(el().querySelectorAll('.tick')).toHaveLength(1);
    tap('Check');
    const a1 = http.expectOne(`${API}/${SID}/attempts`);
    expect(a1.request.body).toMatchObject({ slot: 0, response: 'b' });
    expect(a1.request.body.attemptId).toMatch(/^[0-9a-f-]{36}$/);
    expect(points.refreshes).toBe(1); // the bar's first read
    a1.flush(result(0, true, 3));
    f.detectChanges();
    expect(el().textContent).toContain('+3 points');
    expect(points.refreshes).toBe(2); // points earned: the bar re-reads the ledger total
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
    expect(points.refreshes).toBe(3); // wrong answers earned nothing; the finish (with its bonus) re-reads
    expect(el().querySelector('.pts strong')?.textContent).toBe('33');
    expect(el().textContent).toContain('30-point Daily Mix bonus');
    expect(el().textContent).toContain('3 questions done · 1 right');
    expect(el().textContent).not.toContain('Read aloud'); // Explorer reads it

    tap('One more');
    expect(http.expectOne(API).request.body).toEqual({ kind: 'DAILY_MIX' });
  });

  it('FILL_BLANK: types the missing word; the sentence is read with "blank", and Why? shows the answer', () => {
    grade(GRADE_5);
    http.expectOne(API).flush({ ...mix, itemCount: 1, item: {
      slot: 0, type: 'FILL_BLANK', skillCode: 'E.GRAM.TENSES', difficulty: 4,
      stem: { text: 'Yesterday we ___ to the park. (go)' }, speak: 'Yesterday we blank to the park. (go)',
    } });
    f.detectChanges();
    expect(el().textContent).not.toContain('Hear the word');
    tap('🔊 Read aloud');
    expect(speech.spoken).toEqual(['Yesterday we blank to the park. (go)']);
    for (const k of ['g', 'o', 'e', 'd']) tap(k);
    tap('Check');
    const a = http.expectOne(`${API}/${SID}/attempts`);
    expect(a.request.body).toMatchObject({ slot: 0, response: 'goed' });
    a.flush({ ...result(0, false, 0), feedback: { hint: 'Look at the time words.', explanation: 'Go changes to went.', correctAnswer: 'went' } });
    f.detectChanges();
    expect(el().textContent).not.toContain('went');
    tap('Why?');
    expect(el().textContent).toContain('Go changes to went.');
    expect(el().textContent).toContain('The answer is went');
  });

  it('a gap in a written question is read as "blank", and the answers are read too (docs#213)', () => {
    grade(GRADE_5);
    http.expectOne(API).flush({ ...mix, itemCount: 1, item: {
      slot: 0, type: 'MCQ', skillCode: 'E.GRAM.VERBS', difficulty: 2, readOptions: true,
      stem: { text: 'Which word fits? "The cat ___ asleep."' }, options: [{ id: '0', text: 'am' }, { id: '1', text: 'is' }],
    } });
    f.detectChanges();
    tap('🔊 Read aloud');
    expect(speech.spoken).toEqual(['Which word fits? "The cat blank asleep." am. is.']);
  });

  it('the points open answered questions to look at, and the question to answer now is kept as it was', () => {
    grade(GRADE_5);
    http.expectOne(API).flush({ ...mix, kind: 'EXAM', itemCount: 4, answered: 1 }); // resumed: one answered before
    noEarlier();
    f.detectChanges();
    const points = () => [...el().querySelectorAll<HTMLButtonElement>('.dots button')];
    const open = () => points().map((b) => !b.disabled);
    const press = (i: number) => { points()[i].click(); f.detectChanges(); };
    expect(el().querySelector('.count')?.textContent).toBe('1 of 4 done');
    expect(open()).toEqual([false, true, false, false]); // the earlier one can no longer be built

    tap('trayn');
    tap('Check');
    http.expectOne(`${API}/${SID}/attempts`).flush({ ...result(0, false, 0),
      feedback: { hint: 'Long a.', explanation: 'Train has ai in the middle.', correctAnswer: 'train' } });
    f.detectChanges();
    expect(points()[1].getAttribute('aria-current')).toBe('step'); // its feedback is on screen
    tap('Next');
    http.expectOne(`${API}/${SID}/next`).flush(num);
    f.detectChanges();
    tap('4');
    expect(open()).toEqual([false, true, true, false]);
    expect(points().map((b) => b.classList.contains('shut'))).toEqual([true, false, false, false]);

    press(1);
    expect(points()[1].getAttribute('aria-current')).toBe('step');
    const text = el().querySelector('.body')!.textContent;
    expect(text).toContain('Which spelling is right?');
    expect(text).toContain('Your answer: trayn');
    expect(text).toContain('The answer is train');
    expect(el().querySelector('app-answer-mcq')).toBeNull(); // to look at only
    expect(text).not.toContain('Hint');

    press(2);
    expect(el().querySelector('.q')?.textContent).toBe('6 × 7 = ?');
    expect(el().querySelector('.shown')?.textContent?.trim()).toBe('4'); // the half-typed answer is kept
    press(1);
    tap('Keep going');
    expect(el().querySelector('.q')?.textContent).toBe('6 × 7 = ?');
    // afterEach checks that looking back sent nothing to the server
  });

  it('a resumed quest loads its earlier answers, and one that is gone stays closed (docs#138)', () => {
    grade(GRADE_5);
    http.expectOne(API).flush({ ...mix, kind: 'EXAM', itemCount: 4, answered: 2, item: num });
    f.detectChanges();
    const points = () => [...el().querySelectorAll<HTMLButtonElement>('.dots button')];
    expect(points().map((b) => !b.disabled)).toEqual([false, false, true, false]); // the quest does not wait for them
    tap('4');
    http.expectOne(`${API}/${SID}/attempts`).flush([{ number: 2, item: mcq, response: 'a', result: result(0, false, 0) }]);
    f.detectChanges();
    expect(points().map((b) => !b.disabled)).toEqual([false, true, true, false]);
    expect(points()[0].classList).toContain('shut');
    points()[1].click();
    f.detectChanges();
    expect(el().querySelector('.body')!.textContent).toContain('Your answer: trayn');
    tap('Keep going');
    expect(el().querySelector('.shown')?.textContent?.trim()).toBe('4');
  });

  it('looking back at a dictation never shows the word', () => {
    grade(GRADE_5);
    http.expectOne(API).flush({ ...mix, item: { ...dict, slot: 0 } });
    f.detectChanges();
    for (const k of ['r', 'a', 'i', 'n']) tap(k);
    tap('Check');
    http.expectOne(`${API}/${SID}/attempts`).flush(result(0, true, 3));
    f.detectChanges();
    tap('Next');
    http.expectOne(`${API}/${SID}/next`).flush(num);
    f.detectChanges();
    el().querySelector<HTMLButtonElement>('.dots button')!.click();
    f.detectChanges();
    expect(el().querySelector('.q')?.textContent).toBe('Listen and spell the word.');
    expect(el().textContent).not.toMatch(/rain/i);
    tap('🔊 Hear why');
    expect(speech.spoken.at(-1)).toBe('Rain has ai in the middle.');
  });

  it('asks the server for a hint and keeps the same attemptId when an answer must be retried', () => {
    grade(GRADE_5);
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
    grade(GRADE_5);
    speech.available.set(false);
    http.expectOne(API).flush({ ...mix, item: dict });
    f.detectChanges();
    expect(el().textContent).toContain('this listening question cannot play');
    expect(el().textContent).not.toMatch(/rain/i);
  });

  it('Stop finishes early; One more starts a one-skill session from the route code', () => {
    grade(GRADE_5);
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

  describe('exam quest (#66)', () => {
    const EXAMS = '/api/v1/me/exam-seasons';
    const quest: PracticeSession = { ...mix, kind: 'EXAM', questPhase: 'LEARNING', answered: 1, item: { ...num, slot: 2 } };
    const conflict = { status: 409, statusText: 'Conflict' };
    const sum = (extra: object) => ({
      id: SID, kind: 'EXAM', itemCount: 3, complete: true, bonusPoints: 0, status: 'FINISHED',
      startedAt: mix.startedAt, attempts: 3, correct: 2, pointsAwarded: 6, ...extra,
    });
    const labels = () => [...el().querySelectorAll('button')].map((b) => b.textContent?.trim());
    beforeEach(() => {
      f.componentRef.setInput('exam', true);
      grade(GRADE_5);
    });

    // The slot (2) runs ahead of the answers (1) after a stop on an open question: the dots follow the answers.
    it('resumes where it stopped, and a finished quest offers no second one', () => {
      const start = http.expectOne(API);
      expect(start.request.body).toEqual({ kind: 'EXAM' });
      start.flush(quest);
      noEarlier();
      f.detectChanges();
      expect(el().querySelectorAll('.dots button.done')).toHaveLength(1);
      tap('4');
      tap('Check');
      http.expectOne(`${API}/${SID}/attempts`).flush(result(2, true, 3));
      f.detectChanges();
      tap('Next');
      http.expectOne(`${API}/${SID}/next`).flush(null, { status: 204, statusText: 'No Content' });
      http.expectOne(`${API}/${SID}/finish`).flush(sum({ bonusPoints: 50 }));
      f.detectChanges();
      expect(el().textContent).toContain('Quest done!');
      expect(el().textContent).toContain('50-point bonus for keeping up your quests');
      expect(el().textContent).not.toContain('Daily Mix');
      expect(labels()).toEqual(['Done']);
    });

    it('a stopped quest can go on', () => {
      http.expectOne(API).flush(quest);
      noEarlier();
      f.detectChanges();
      tap('Stop');
      http.expectOne(`${API}/${SID}/finish`).flush(sum({ complete: false }));
      f.detectChanges();
      expect(el().textContent).not.toContain('Quest done!');
      tap('Keep going');
      expect(http.expectOne(API).request.body).toEqual({ kind: 'EXAM' });
    });

    it.each([[true, 'Come back tomorrow!'], [false, 'Your Daily Mix is back!']])(
      'says why there is no quest (exam mode %s)', (examMode, text) => {
        http.expectOne(API).flush(null, conflict);
        http.expectOne(EXAMS).flush({ examMode, seasons: [] });
        f.detectChanges();
        expect(el().textContent).toContain(text);
        expect(labels()).toEqual(['Go home']);
      });

    it('ends with its summary when the quest closes midway', () => {
      http.expectOne(API).flush(quest);
      noEarlier();
      f.detectChanges();
      tap('4');
      tap('Check');
      http.expectOne(`${API}/${SID}/attempts`).flush(result(2, true, 3));
      f.detectChanges();
      tap('Next');
      http.expectOne(`${API}/${SID}/next`).flush(null, conflict);
      http.expectOne(`${API}/${SID}/finish`).flush(sum({ complete: false }));
      f.detectChanges();
      expect(el().textContent).toContain('Well done!');
    });
  });

  it('goes back to the page of the topic it was started on (#190)', () => {
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    f.componentRef.setInput('code', 'M.MUL.FACTS.6-9');
    f.componentRef.setInput('topic', 'true');
    f.componentRef.setInput('q', 'tabels');
    f.detectChanges();
    grade(GRADE_5);
    http.expectOne(API).flush({ ...mix, kind: 'SKILL', skillCode: 'M.MUL.FACTS.6-9', item: mcq });
    f.detectChanges();
    tap('Stop');
    http.expectOne(`${API}/${SID}/finish`).flush({
      id: SID, kind: 'SKILL', bonusPoints: 0, status: 'FINISHED', startedAt: mix.startedAt, attempts: 0, correct: 0, pointsAwarded: 0,
    });
    f.detectChanges();
    tap('Done');
    expect(navigate).toHaveBeenCalledWith(['/topic', 'M.MUL.FACTS.6-9'], { queryParams: { q: 'tabels' } });
  });

  it('practises one chapter of the book and ends with its own summary (#121)', () => {
    f.componentRef.setInput('chapter', 'NCERT.TB5.C02');
    f.detectChanges();
    http.expectOne(SKILLS).flush({ grade: GRADE_5, skills: [] });
    const start = http.expectOne(API);
    expect(start.request.body).toEqual({ kind: 'BOOK', chapterCode: 'NCERT.TB5.C02' });
    start.flush({ ...mix, kind: 'BOOK', chapterCode: 'NCERT.TB5.C02', itemCount: 10, item: num });
    f.detectChanges();
    tap('Stop');
    http.expectOne(`${API}/${SID}/finish`).flush({
      id: SID, kind: 'BOOK', itemCount: 10, complete: true, status: 'FINISHED', startedAt: mix.startedAt, attempts: 10,
      correct: 8, pointsAwarded: 16, bonusPoints: 0,
    });
    f.detectChanges();
    expect(el().textContent).toContain('Chapter practice done!');
    expect(el().textContent).not.toContain('bonus');
  });

  it('asks for the advanced questions of a chapter (#131)', () => {
    f.componentRef.setInput('chapter', 'NCERT.TB5.C02');
    f.componentRef.setInput('advanced', true);
    f.detectChanges();
    http.expectOne(SKILLS).flush({ grade: GRADE_5, skills: [] });
    expect(http.expectOne(API).request.body).toEqual({ kind: 'BOOK', chapterCode: 'NCERT.TB5.C02', advanced: true });
  });

  describe('mission quick check (#107)', () => {
    const CODE = 'NCERT.TB5.C01.M1';
    const check: PracticeSession = { ...mix, kind: 'MISSION', missionCode: CODE, itemCount: 1, item: num };
    const sum = (extra: object) => ({
      id: SID, kind: 'MISSION', itemCount: 1, complete: true, rightNeeded: 1, passed: true, bonusPoints: 15, status: 'FINISHED',
      startedAt: mix.startedAt, attempts: 1, correct: 1, pointsAwarded: 3, ...extra,
    });
    const labels = () => [...el().querySelectorAll('button')].map((b) => b.textContent?.trim());
    beforeEach(() => {
      f.componentRef.setInput('mission', CODE);
      grade(GRADE_5);
    });

    it('starts the check of the mission and shows the points the server gave', () => {
      const start = http.expectOne(API);
      expect(start.request.body).toEqual({ kind: 'MISSION', missionCode: CODE });
      start.flush(check);
      f.detectChanges();
      tap('4');
      tap('Check');
      http.expectOne(`${API}/${SID}/attempts`).flush(result(1, true, 3));
      f.detectChanges();
      tap('Next');
      http.expectOne(`${API}/${SID}/next`).flush(null, { status: 204, statusText: 'No Content' });
      http.expectOne(`${API}/${SID}/finish`).flush(sum({}));
      f.detectChanges();
      expect(el().textContent).toContain('Mission done!');
      expect(el().querySelector('.pts strong')?.textContent).toBe('18');
      expect(el().textContent).toContain('15-point mission bonus');
      expect(labels()).toEqual(['Done']);
    });

    it('a stopped check is not done and can be tried again', () => {
      http.expectOne(API).flush(check);
      f.detectChanges();
      tap('Stop');
      http.expectOne(`${API}/${SID}/finish`).flush(sum({ complete: false, passed: false, bonusPoints: 0, attempts: 0, correct: 0 }));
      f.detectChanges();
      expect(el().textContent).not.toContain('Mission done!');
      expect(el().textContent).toContain('Answer all the questions to finish your mission.');
      tap('Try again');
      expect(http.expectOne(API).request.body).toEqual({ kind: 'MISSION', missionCode: CODE });
    });

    it('never calls a check failed when the API does not say so (#156)', () => {
      http.expectOne(API).flush(check);
      f.detectChanges();
      tap('Stop');
      http.expectOne(`${API}/${SID}/finish`).flush(sum({ passed: undefined, rightNeeded: undefined }));
      f.detectChanges();
      expect(el().textContent).toContain('Mission done!');
      expect(labels()).toEqual(['Done']);
    });

    it('a check with too few right is not done: new questions, or the lesson again (#156)', () => {
      http.expectOne(API).flush(check);
      f.detectChanges();
      tap('Stop');
      http.expectOne(`${API}/${SID}/finish`).flush(sum({
        itemCount: 3, attempts: 3, correct: 1, rightNeeded: 2, passed: false, bonusPoints: 0 }));
      f.detectChanges();
      expect(el().textContent).not.toContain('Mission done!');
      expect(el().textContent).not.toContain('bonus');
      expect(el().textContent).toContain('You need 2 right. Try again with new questions!');
      expect(labels()).toEqual(['Try again', 'Done']);
      expect(el().querySelector('.go a')?.getAttribute('href')).toBe(`/mission/${CODE}?again=true`);
      tap('Try again');
      expect(http.expectOne(API).request.body).toEqual({ kind: 'MISSION', missionCode: CODE });
    });
  });

  it('goes Home when the Daily Mix is paused by exam mode (#66)', () => {
    const go: string[] = [];
    TestBed.inject(Router).navigateByUrl = (url) => { go.push(String(url)); return Promise.resolve(true); };
    grade(GRADE_5);
    http.expectOne(API).flush(null, { status: 409, statusText: 'Conflict' });
    expect(go).toEqual(['/']);
  });

  describe('grade bands (#18)', () => {
    const band = () => document.documentElement.dataset['band'];

    it('Junior (Grade 2): reads aloud only on a tap, except dictation; letter pad only, 64 px targets', () => {
      expect(band()).toBeUndefined();
      http.expectNone(API); // no session before the band is known
      grade(GRADE_2);
      expect(band()).toBe('junior');
      http.expectOne(API).flush({ ...mix, item: mcq });
      f.detectChanges();
      expect(speech.spoken).toEqual([]);
      tap('🔊 Read aloud');
      expect(speech.spoken).toEqual(['Which spelling is right?']);
      tap('💡 Hint');
      http.expectOne(`${API}/${SID}/hint`).flush({ slot: 0, hint: 'Long a in the middle.' });
      f.detectChanges();
      expect(speech.spoken).toHaveLength(1);
      tap('🔊 Hear the clue');
      expect(speech.spoken.at(-1)).toBe('Long a in the middle.');
      tap('train');
      tap('Check');
      http.expectOne(`${API}/${SID}/attempts`).flush(result(0, true, 3));
      f.detectChanges();
      tap('Next');
      http.expectOne(`${API}/${SID}/next`).flush(dict);
      f.detectChanges();
      expect(speech.spoken.at(-1)).toBe('rain');
      expect(el().querySelector('input')).toBeNull();
      for (const k of ['r', 'a', 'n']) tap(k);
      expect(el().querySelector('output.shown')?.textContent?.trim()).toBe('ran');
      tap('Check');
      http.expectOne(`${API}/${SID}/attempts`).flush(result(2, false, 0));
      f.detectChanges();
      expect(speech.spoken.at(-1)).toBe('rain');
      tap('🔊 Hear the clue');
      expect(speech.spoken.at(-1)).toBe('Listen for the long a.');
      expect(el().textContent).not.toMatch(/rain/i);
    });

    it('Junior can hear the summary (#146)', () => {
      grade(GRADE_2);
      http.expectOne(API).flush(mix);
      f.detectChanges();
      tap('Stop');
      http.expectOne(`${API}/${SID}/finish`).flush({
        id: SID, kind: 'DAILY_MIX', itemCount: 3, complete: true, bonusPoints: 30, status: 'FINISHED',
        startedAt: mix.startedAt, attempts: 3, correct: 1, pointsAwarded: 3,
      });
      f.detectChanges();
      tap('🔊 Read aloud');
      expect(speech.spoken.at(-1)).toBe(
        'Daily Mix done! 33 points, including a 30-point Daily Mix bonus. 3 questions done, 1 right.');
    });

    /** Written questions of a lesson (docs#184): every answer has a picture, one here has no words. */
    const pictures: ServedItem = {
      slot: 0, type: 'MCQ', skillCode: 'S.DISC.MATERIALS', difficulty: 1, stem: { text: 'Which hat keeps the rain out?' },
      readOptions: true,
      options: [
        { id: '2', text: 'Wool', media: { url: '/api/v1/media/wool', alt: 'A woolly hat.', mime: 'image/svg+xml' } },
        { id: '0', text: '', media: { url: '/api/v1/media/plastic', alt: 'A shiny yellow hat.', mime: 'image/svg+xml' } },
      ],
    };

    it('Junior can answer with pictures by listening only (docs#184)', () => {
      grade(GRADE_2);
      http.expectOne(API).flush({ ...mix, item: pictures });
      f.detectChanges();
      tap('🔊 Read aloud');
      expect(speech.spoken).toEqual(['Which hat keeps the rain out? Wool. A shiny yellow hat.']);
      const images = [...el().querySelectorAll<HTMLImageElement>('.choice img')];
      expect(images.map((i) => [i.getAttribute('src'), i.alt])).toEqual([
        ['/api/v1/media/wool', 'A woolly hat.'], ['/api/v1/media/plastic', 'A shiny yellow hat.']]);
      images[1].closest('button')!.click();
      expect(speech.spoken.at(-1)).toBe('A shiny yellow hat.');
      tap('Wool');
      expect(speech.spoken.at(-1)).toBe('Wool');
      tap('Check');
      const sent = http.expectOne(`${API}/${SID}/attempts`);
      expect(sent.request.body).toMatchObject({ response: '2' });
      sent.flush({ ...result(0, false, 0), feedback: { hint: 'Water runs off plastic.', explanation: 'Plastic keeps water out.',
        correctAnswer: 'A shiny yellow hat.', correctMedia: pictures.options![1].media } });
      f.detectChanges();
      tap('🔊 Hear the clue');
      expect(speech.spoken.at(-1)).toBe('Water runs off plastic.');
      expect(el().querySelector('.panel img')).toBeNull(); // the answer waits for Why?
      tap('Why?');
      tap('🔊 Hear why');
      expect(speech.spoken.at(-1)).toBe('Plastic keeps water out.');
      expect(el().querySelector('.panel img')?.getAttribute('alt')).toBe('A shiny yellow hat.');
      expect(el().querySelector('.panel')?.textContent).toMatch(/The answer is\s+this one:/);
      tap('Next');
      http.expectOne(`${API}/${SID}/next`).flush({ ...mcq, slot: 1 });
      f.detectChanges();
      el().querySelector<HTMLButtonElement>('.dots button')!.click(); // look back
      f.detectChanges();
      expect([...el().querySelectorAll<HTMLImageElement>('.panel img')].map((i) => i.alt)).toEqual([
        'A woolly hat.', 'A shiny yellow hat.']);
    });

    it('answers are read aloud only where the server allows it', () => {
      grade(GRADE_2);
      http.expectOne(API).flush({ ...mix, item: { ...pictures, readOptions: undefined } });
      f.detectChanges();
      tap('Wool');
      expect(speech.spoken).toEqual([]);
      tap('🔊 Read aloud');
      expect(speech.spoken).toEqual(['Which hat keeps the rain out?']);
    });

    it('Explorer hears the answers only from the Read aloud button', () => {
      grade(GRADE_5);
      http.expectOne(API).flush({ ...mix, item: pictures });
      f.detectChanges();
      tap('Wool');
      expect(speech.spoken).toEqual([]);
      tap('🔊 Read aloud');
      expect(speech.spoken).toEqual(['Which hat keeps the rain out? Wool. A shiny yellow hat.']);
    });

    it('Explorer (Grade 5): reads only dictation aloud and offers a typing field', () => {
      grade(GRADE_5);
      expect(band()).toBe('explorer');
      http.expectOne(API).flush({ ...mix, item: mcq });
      f.detectChanges();
      expect(speech.spoken).toEqual([]);
      tap('train');
      tap('Check');
      http.expectOne(`${API}/${SID}/attempts`).flush(result(0, true, 3));
      f.detectChanges();
      tap('Next');
      http.expectOne(`${API}/${SID}/next`).flush(dict);
      f.detectChanges();
      expect(speech.spoken).toEqual(['rain']);
      const input = el().querySelector('input')!;
      input.value = 'rain';
      input.dispatchEvent(new Event('input'));
      f.detectChanges();
      expect(el().textContent).not.toMatch(/rain/i); // the typed word lives in the input's value only
    });

    it('falls back to Junior when the grade cannot be read, and still starts the session', () => {
      http.expectOne(SKILLS).flush(null, { status: 404, statusText: 'Not Found' });
      f.detectChanges();
      expect(band()).toBe('junior');
      http.expectOne(API).flush({ ...mix, item: mcq });
      f.detectChanges();
      expect(speech.spoken).toEqual([]);
      expect(el().textContent).toContain('Which spelling is right?');
    });
  });

  describe('Proof Round (#160)', () => {
    const proof: PracticeSession = { ...mix, kind: 'PROOF', itemCount: 2, answered: 0, item: { ...num, slot: 0, secondsLeft: 90 } };
    const open = (body: object = proof, status?: { status: number; statusText: string }) => {
      http.expectOne(SKILLS).flush({ grade: GRADE_5, skills: [] });
      const start = http.expectOne(API);
      expect(start.request.body).toEqual({ kind: 'PROOF' });
      start.flush(body, status);
      f.detectChanges();
    };
    beforeEach(() => f.componentRef.setInput('proof', true));

    it('has a clock and no hint, and says when a right answer came too late', () => {
      open();
      expect(el().querySelector('.clock')?.textContent).toContain('1:30');
      expect(el().textContent).not.toContain('Hint');
      expect(el().querySelector('app-points-bar')).toBeNull(); // the round earns none
      f.componentInstance['value'].set('42');
      f.detectChanges();
      tap('Check');
      http.expectOne(`${API}/${SID}/attempts`).flush({ ...result(0, true, 0), late: true });
      f.detectChanges();
      expect(el().textContent).toContain('does not count');
      expect(el().querySelector('.clock')).toBeNull();
    });

    it('keeps the clock going when an answer does not arrive', () => {
      vi.useFakeTimers();
      try {
        open();
        f.componentInstance['value'].set('42');
        f.detectChanges();
        tap('Check');
        http.expectOne(`${API}/${SID}/attempts`).flush(null, { status: 503, statusText: 'Down' });
        vi.advanceTimersByTime(60_000);
        f.detectChanges();
        tap('Try again');
        expect(el().querySelector('.clock')?.textContent).toContain('0:30');
      } finally {
        vi.useRealTimers();
      }
    });

    it('leaves without ending the round, so it can go on later', () => {
      const go: string[] = [];
      TestBed.inject(Router).navigateByUrl = (url) => { go.push(String(url)); return Promise.resolve(true); };
      open();
      tap('Stop');
      expect(go).toEqual(['/']);
      http.expectNone(`${API}/${SID}/finish`);
    });

    it('says how many of the points count, and offers no second round', () => {
      open({ ...proof, item: null });
      const summary = { id: SID, kind: 'PROOF', itemCount: 2, complete: true, status: 'FINISHED', startedAt: mix.startedAt,
        attempts: 2, correct: 1, pointsAwarded: 0, bonusPoints: 0, proof: { points: 640, payablePoints: 400 } };
      http.expectOne(`${API}/${SID}/finish`).flush(summary);
      f.detectChanges();
      expect(el().textContent).toContain('Proof Round done!');
      expect(el().textContent).toContain('400 of your 640 points count.');
      expect(el().textContent).not.toMatch(/One more|(^|\D)0 points/);
    });

    it('explains when it is done or there is none', () => {
      open({}, { status: 409, statusText: 'Conflict' });
      expect(el().textContent).toContain('Your Proof Round is done');
    });
  });
});
