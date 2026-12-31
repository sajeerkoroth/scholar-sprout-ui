import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { MissionStep } from '../../core/api/mission.service';
import { SpeechService } from '../../core/speech/speech.service';
import { MissionPage } from './mission';
import { mixed, spoken, thingScale } from './mission-text';
import { thinkRows, thinkSum } from './step-rows';

/** Synthetic missions only. */
const CODE = 'NCERT.TB5.C01.M1';
const URL = `/api/v1/me/missions/${CODE}`;
const story: MissionStep = { kind: 'story', say: 'Hello there!', pics: [{ type: 'bar', parts: 4, shaded: 1, label: '1/4' }] };

class FakeSpeech {
  readonly available = signal(true);
  spoken: string[] = [];
  speak(t: string) { this.spoken.push(t); }
  prime() {}
  stop() {}
}

describe('Mission player (#107)', () => {
  window.scrollTo = () => {}; // not in jsdom
  let f: ComponentFixture<MissionPage>;
  let http: HttpTestingController;
  let speech: FakeSpeech;
  let go: unknown[][];
  const el = () => f.nativeElement as HTMLElement;
  const buttons = () => [...el().querySelectorAll('button')];
  const button = (text: string) => {
    const b = buttons().find((x) => x.textContent?.trim() === text || x.getAttribute('aria-label') === text);
    if (!b) throw new Error(`no button "${text}" in: ${el().textContent}`);
    return b;
  };
  const tap = (text: string, times = 1) => {
    for (let i = 0; i < times; i++) {
      button(text).click();
      f.detectChanges();
    }
  };
  const robot = () => el().querySelector('.says')?.textContent;
  const nextOpen = () => !el().querySelector<HTMLButtonElement>('.bar button')!.disabled;

  beforeEach(() => {
    speech = new FakeSpeech();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([]),
        { provide: SpeechService, useValue: speech }],
    });
    http = TestBed.inject(HttpTestingController);
    go = [];
    TestBed.inject(Router).navigate = (...args) => { go.push(args); return Promise.resolve(true); };
  });
  /** Takes the saved progress sent so far; returns the step counts. */
  const saved = () => http.match((r) => r.method === 'PUT' && r.url.endsWith('/progress')).map((r) => {
    if (!r.cancelled) r.flush(null, { status: 204, statusText: 'No Content' });
    return r.request.body.playedSteps;
  });

  afterEach(() => {
    saved();
    http.verify();
    delete document.documentElement.dataset['band'];
  });

  const create = (grade = 5) => {
    f = TestBed.createComponent(MissionPage);
    f.componentRef.setInput('code', CODE);
    f.detectChanges();
    http.expectOne('/api/v1/me/skills').flush({ grade, skills: [] });
  };
  const open = (steps: MissionStep[], grade = 5, before: { done: boolean; playedSteps: number; points?: number } = { done: false, playedSteps: 0 }) => {
    create(grade);
    http.expectOne(URL).flush({ code: CODE, chapterCode: 'NCERT.TB5.C01', title: 'Test mission', minutes: 4, points: before.done ? 0 : 15, ...before, steps });
    f.detectChanges();
  };

  it('goes from the last step to the quick check', () => {
    open([story, { kind: 'recap', say: 'Well done.' }]);
    expect(robot()).toBe('Hello there!');
    expect(el().querySelector('[role="img"]')?.getAttribute('aria-label')).toBe('A bar with 4 equal parts, 1 coloured');
    tap('Next');
    expect(robot()).toBe('Well done.');
    tap('Quick check');
    expect(go).toEqual([[['/play/mission', CODE], { replaceUrl: true }]]);
  });

  it('the points go back to a played step and forward again, never past the first unplayed one', () => {
    const cut = (say: string): MissionStep => ({ kind: 'cut', say, done: 'Cut!', parts: 2, shaded: 1, times: 2 });
    open([story, cut('First cut.'), cut('Second cut.'), { kind: 'recap', say: 'Well done.' }]);
    const point = (n: number) => button(`Step ${n} of 4`);
    expect([1, 2, 3, 4].map((n) => point(n).disabled)).toEqual([false, false, true, true]);
    tap('Next');
    expect(nextOpen()).toBe(false);
    tap('✂️ Cut');
    expect([1, 2, 3, 4].map((n) => point(n).disabled)).toEqual([false, false, false, true]);
    tap('Next');

    tap('Step 2 of 4');
    expect(robot()).toBe('First cut.');
    expect(point(2).getAttribute('aria-current')).toBe('step');
    expect(button('✂️ Cut').disabled).toBe(false); // fresh, to play again
    expect(nextOpen()).toBe(true); // but it need not be
    tap('Step 1 of 4');
    expect(robot()).toBe('Hello there!');
    tap('Step 3 of 4');
    expect(robot()).toBe('Second cut.');
    expect(nextOpen()).toBe(false);
    expect(point(4).disabled).toBe(true);
  });

  const four: MissionStep[] = [story, { kind: 'story', say: 'Second.' }, { kind: 'story', say: 'Third.' }, { kind: 'recap', say: 'Bye.' }];

  it('saves each newly played step once (docs#138)', () => {
    open(four);
    expect(saved()).toEqual([1]);
    tap('Next');
    expect(saved()).toEqual([2]);
    tap('Step 1 of 4');
    expect(saved()).toEqual([]); // played already
  });

  it('goes on at the next step after leaving, with the played ones open (docs#138)', () => {
    open(four, 5, { done: false, playedSteps: 2 });
    expect(robot()).toBe('Third.');
    expect([1, 2, 3, 4].map((n) => !button(`Step ${n} of 4`).disabled)).toEqual([true, true, true, true]); // a story counts as played when it opens
    expect(saved()).toEqual([3]);
    tap('Step 1 of 4');
    expect(robot()).toBe('Hello there!');
  });

  it('opens at the first step again after a check not passed (#156)', () => {
    f = TestBed.createComponent(MissionPage);
    f.componentRef.setInput('code', CODE);
    f.componentRef.setInput('again', 'true');
    f.detectChanges();
    http.expectOne('/api/v1/me/skills').flush({ grade: 5, skills: [] });
    http.expectOne(URL).flush({ code: CODE, chapterCode: 'NCERT.TB5.C01', title: 'T', minutes: 4, done: false, points: 15,
      playedSteps: 4, steps: four });
    f.detectChanges();
    expect(robot()).toBe('Hello there!');
    expect([1, 2, 3, 4].map((n) => !button(`Step ${n} of 4`).disabled)).toEqual([true, true, true, true]);
  });

  it('a mission done before starts at the first step with every point open', () => {
    const cut: MissionStep = { kind: 'cut', say: 'Cut it.', done: 'Cut!', parts: 2, shaded: 1, times: 2 };
    open([story, cut, { kind: 'recap', say: 'Bye.' }], 5, { done: true, playedSteps: 3 });
    expect(robot()).toBe('Hello there!');
    tap('Step 3 of 3');
    expect(robot()).toBe('Bye.');
    tap('Step 2 of 3');
    expect(nextOpen()).toBe(true);
    expect(saved()).toEqual([]);
  });

  it.each([
    ['is not done', { done: false, playedSteps: 0 }, 'Pass the quick check to earn 15 points.'],
    ['is done', { done: true, playedSteps: 1 }, 'Done. Play again for practice.'],
    ['is on mastered skills', { done: false, playedSteps: 0, points: 0 }, 'For practice: you know this already.'],
  ])('says what the lesson is worth when it %s (#156)', (_, before, text) => {
    open([story], 5, before);
    expect(el().querySelector('.worth')?.textContent).toBe(text);
  });

  it('Stop goes back to the chapter', () => {
    open([story]);
    tap('Stop');
    expect(go[0][0]).toEqual(['/chapter', 'NCERT.TB5.C01']);
  });

  it('Stop goes back to the lessons from a topic lesson (#181)', () => {
    create(5);
    http.expectOne(URL).flush({ code: CODE, skillCode: 'S.MAT.WATER', title: 'T', minutes: 4, done: false, points: 15, playedSteps: 0, steps: [story] });
    f.detectChanges();
    tap('Stop');
    expect(go[0][0]).toEqual(['/lessons', 'science']);
  });

  it('reads every step and reply aloud to Junior', () => {
    const steps: MissionStep[] = [story, { kind: 'cut', say: 'Cut it.', done: 'Still 1/2!', parts: 2, shaded: 1, times: 2 }];
    open(steps, 2);
    tap('Next');
    tap('✂️ Cut');
    expect(speech.spoken).toEqual(['Hello there!', 'Cut it.', 'Still 1 over 2!']);
  });

  it('is silent for Explorer until 🔊 is tapped', () => {
    open([story]);
    expect(speech.spoken).toEqual([]);
    tap('🔊 Read aloud');
    expect(speech.spoken).toEqual(['Hello there!']);
  });

  it('cut: splits until the last cut, the share keeping its name', () => {
    open([{ kind: 'cut', say: 'Cut.', done: 'Same share!', parts: 2, shaded: 1, times: 3 }]);
    expect(nextOpen()).toBe(false);
    tap('✂️ Cut');
    expect(el().textContent).toContain('2/4');
    expect(nextOpen()).toBe(false);
    tap('✂️ Cut');
    expect(el().textContent).toContain('3/6');
    expect(robot()).toBe('Same share!');
    expect(nextOpen()).toBe(true);
  });

  it('shade: a wrong amount gets a friendly reply and another try', () => {
    open([{ kind: 'shade', say: 'Match.', done: 'Yes!', parts: 4, target: 2, match: { type: 'bar', parts: 2, shaded: 1 } }]);
    tap('Part 1');
    tap('Check');
    expect(robot()).toContain('Not enough yet');
    tap('Part 3');
    tap('Part 4');
    tap('Check');
    expect(robot()).toContain('too much');
    expect(nextOpen()).toBe(false);
    tap('Part 3');
    tap('Check');
    expect(robot()).toBe('Yes!');
    expect(nextOpen()).toBe(true);
  });

  it('shade: more than one whole', () => {
    open([{ kind: 'shade', say: 'Colour.', done: 'Yes!', wholes: 2, parts: 2, target: 3 }]);
    const parts = el().querySelectorAll<HTMLButtonElement>('.whole button');
    expect(parts).toHaveLength(4);
    [0, 1, 2].forEach((i) => parts[i].click());
    f.detectChanges();
    expect(el().querySelector('.count')?.textContent).toBe('3/2');
    tap('Check');
    expect(nextOpen()).toBe(true);
  });

  it('choose: a wrong pick shows its reply and pictures and can be changed', () => {
    open([{ kind: 'choose', say: 'Which?', options: [
      { text: 'A', right: false, reply: 'Look again.', pics: [{ type: 'stack', count: 3 }] },
      { text: 'B', right: true, reply: 'Right!' },
    ] }]);
    tap('A');
    expect(robot()).toBe('Look again.');
    expect(el().querySelectorAll('.tower span')).toHaveLength(3);
    expect(nextOpen()).toBe(false);
    tap('B');
    expect(robot()).toBe('Right!');
    expect(nextOpen()).toBe(true);
  });

  it('jump: counts equal jumps, past one whole', () => {
    open([{ kind: 'jump', say: 'Jump.', done: 'There!', to: 2, perUnit: 2, target: 3 }]);
    tap('Jump!', 2);
    expect(nextOpen()).toBe(false);
    tap('Jump!');
    expect(el().querySelector('.count')?.textContent).toBe('3/2');
    expect(robot()).toBe('There!');
    expect(button('Jump!').disabled).toBe(true);
  });

  it('balance: is flat only when both sides weigh the same', () => {
    open([{ kind: 'balance', say: 'Balance.', done: 'Flat!', left: '🥥', count: 2, right: '🥭', each: 2 }]);
    const state = () => el().querySelector('.saw')?.getAttribute('aria-label');
    tap('Add one 🥭', 3);
    expect(state()).toContain('left side is down');
    tap('Take away one 🥭');
    tap('Add one 🥭', 2);
    expect(state()).toContain('It is flat');
    expect(robot()).toBe('Flat!');
  });

  it('measure: any guess is fine, then units go end to end; the next measure starts fresh', () => {
    const m = (length: number): MissionStep =>
      ({ kind: 'measure', say: 'Measure.', done: `${length} hands.`, thing: 'mat', unit: '✋', unitName: 'hands', length, guess: true });
    open([m(2), m(3)]);
    tap('9');
    expect(el().textContent).toContain('Your guess: 9');
    tap('Add ✋', 2);
    expect(robot()).toBe('2 hands.');
    tap('Next');
    expect(el().querySelectorAll('.guesses button')).toHaveLength(12);
    expect(nextOpen()).toBe(false);
  });

  it('pour: fills cup by cup', () => {
    open([{ kind: 'pour', say: 'Pour.', done: 'Full!', thing: 'jug', unit: '🥛', unitName: 'glasses', holds: 2 }]);
    tap('Pour 🥛');
    expect(nextOpen()).toBe(false);
    tap('Pour 🥛');
    expect(el().querySelector('.jar')?.getAttribute('aria-label')).toBe('The jug is full');
    expect(robot()).toBe('Full!');
  });

  it('order: mixed up at first, taps in the right order only', () => {
    const items = ['one', 'two', 'three'].map((text) => ({ icon: '🌳', text }));
    open([{ kind: 'order', say: 'Order.', done: 'Done!', items }]);
    const row = (text: string) => buttons().find((b) => b.querySelector('.text')?.textContent === text)!;
    expect([...el().querySelectorAll('.text')].map((t) => t.textContent)).not.toEqual(['one', 'two', 'three']);
    row('two').click();
    f.detectChanges();
    expect(robot()).toContain('Not that one yet');
    for (const t of ['one', 'two', 'three']) row(t).click();
    f.detectChanges();
    expect(robot()).toBe('Done!');
    expect(nextOpen()).toBe(true);
  });

  /** Types a number on the keypad and checks it. */
  const answer = (n: number) => {
    for (const d of String(n)) tap(d);
    tap('Check');
  };
  const sumCells = () => [...el().querySelectorAll('.sum tbody tr')].map((r) => [...r.children].map((c) => c.textContent?.trim()).join('|'));

  it('garland, adding: ties 10 ones into a ten, the written sum follows, and mistakes get a way to think (#154)', () => {
    open([{ kind: 'garland', say: 'Add.', done: '42 flowers!', icon: '🌼', start: 27, op: 'add', change: 15 }]);
    expect(sumCells()).toEqual(['||', '|2|7', '+|1|5', '||']);
    for (let i = 1; i <= 7; i++) tap(`Loose one ${i}`);
    tap('Tie a ten');
    expect(robot()).toBe('You have 7 on the string. A ten needs 10. How many more?');
    for (let i = 8; i <= 11; i++) tap(`Loose one ${i}`);
    expect(robot()).toContain('has 10 already');
    tap('Tie a ten');
    expect(sumCells()[0]).toBe('|1|');
    expect(el().querySelectorAll('.string')).toHaveLength(4);
    expect(el().querySelector('.things')?.getAttribute('aria-label')).not.toContain('4');
    answer(32);
    expect(robot()).toContain('32 forgets the new ten');
    answer(41);
    expect(robot()).toBe('4 tens make 40. Then add the 2 loose ones.');
    expect(nextOpen()).toBe(false);
    answer(42);
    expect(robot()).toBe('42 flowers!');
    expect(sumCells()[3]).toBe('|4|2');
    expect(nextOpen()).toBe(true);
  });

  it('garland, taking away: too few loose ones lead to opening a ten (#154)', () => {
    open([{ kind: 'garland', say: 'Take.', done: '27 left!', icon: '🌼', start: 42, op: 'take', change: 15 }]);
    tap('Take 5 ones');
    expect(robot()).toBe('We need to take 5, but only 2 are loose. Where can we get more?');
    tap('Take 1 ten');
    tap('Open a ten');
    expect(robot()).toContain('12 loose ones');
    expect(sumCells()[0]).toBe('|3|12');
    tap('Take 5 ones');
    answer(33);
    expect(robot()).toContain('Look at the loose ones after you opened the ten');
    answer(27);
    expect(robot()).toBe('27 left!');
    expect(nextOpen()).toBe(true);
  });

  it('garland: right ones but wrong tens is not sent back to the ones (#154)', () => {
    open([{ kind: 'garland', say: 'Take.', done: '25 left!', icon: '🌼', start: 42, op: 'take', change: 17 }]);
    tap('Open a ten');
    tap('Take 7 ones');
    tap('Take 1 ten');
    answer(15);
    expect(robot()).toBe('Not 15. Count the strings in tens first. Then count on the loose ones.');
  });

  it('garland: no tens to take, and none left (#154)', () => {
    open([{ kind: 'garland', say: 'Take.', done: '3 left!', icon: '🌼', start: 12, op: 'take', change: 9 }]);
    expect(buttons().some((b) => b.textContent?.includes('Take 0'))).toBe(false);
    tap('Open a ten');
    tap('Take 9 ones');
    answer(13);
    expect(robot()).toContain('forgets that you opened a ten');
    answer(9);
    expect(robot()).toBe('No tens are left. Count only the loose ones.');
    answer(3);
    expect(nextOpen()).toBe(true);
  });

  it('rows: Help me clears a half-typed answer (#154)', () => {
    open([{ kind: 'rows', say: 'In your head!', done: 'Yes!', rows: 9, of: 7, known: [5, 10], picture: false }]);
    tap('5');
    tap('Help me');
    tap('5 × 7 = 35');
    answer(28);
    expect(robot()).toBe('Yes, 28! Now put the two parts together.');
  });

  it('brings the words back into view when a reply comes while they are above the screen (#154)', () => {
    open([{ kind: 'rows', say: 'Add.', done: 'Yes!', rows: 6, of: 7, known: [5] }]);
    const words = el().querySelector<HTMLElement>('.words')!;
    let scrolled = 0;
    words.scrollIntoView = () => { scrolled++; };
    answer(30);
    expect(scrolled).toBe(0); // in view already
    words.getBoundingClientRect = () => ({ top: -200 }) as DOMRect;
    answer(31);
    expect(scrolled).toBe(1);
  });

  it('rows: one more row from a given fact (#154)', () => {
    open([{ kind: 'rows', say: 'Add.', done: 'Yes!', rows: 6, of: 7, known: [5] }]);
    expect(el().querySelector('.ask')?.textContent).toBe('35 + 7 = ?');
    answer(30);
    expect(robot()).toBe('30 is too small. 5 rows already make 35.');
    answer(36);
    expect(robot()).toBe('Not 36. 35 + 5 = 40. Then add 2 more.');
    answer(42);
    expect(robot()).toBe('Yes!');
    expect(el().querySelector('.goal')?.textContent).toBe('6 × 7 = 42');
    expect(nextOpen()).toBe(true);
  });

  it('rows: picks a fact that is too big, then takes rows away (#154)', () => {
    open([{ kind: 'rows', say: 'Pick.', done: 'Yes!', rows: 7, of: 8, known: [5, 10] }]);
    expect(el().querySelector('app-answer-number')).toBeNull();
    tap('10 × 8 = 80');
    expect(robot()).toBe('That is 3 rows too many. How many in those 3 rows?');
    answer(20);
    expect(robot()).toBe('Not 20. 2 rows of 8 make 16. Add one more 8.');
    answer(24);
    expect(robot()).toBe('Yes, 24! Now take it away from 80.');
    answer(80);
    expect(robot()).toBe('80 is too big. We need fewer than 80.');
    answer(56);
    expect(nextOpen()).toBe(true);
  });

  it('rows: with no picture the rows come only as help (#154)', () => {
    const step: MissionStep = { kind: 'rows', say: 'In your head!', done: 'Yes!', rows: 8, of: 6, known: [4], picture: false };
    open([step, step]);
    expect(el().querySelector('.floor')).toBeNull();
    answer(48);
    expect(robot()).toBe('Yes!');
    tap('Next');
    tap('Help me');
    expect(robot()).toBe('4 rows of 6 make 24. The same again. Double it!');
    expect(el().querySelectorAll('.strip')).toHaveLength(8);
    answer(48);
    expect(nextOpen()).toBe(true);
  });

  it('loads the other mission when only the code changes', () => {
    open([story]);
    f.componentRef.setInput('code', 'NCERT.TB5.C01.M2');
    f.detectChanges();
    http.expectOne('/api/v1/me/missions/NCERT.TB5.C01.M2').flush({
      code: 'NCERT.TB5.C01.M2', chapterCode: 'NCERT.TB5.C01', title: 'Second', minutes: 4, done: false, points: 15, playedSteps: 0, steps: [story] });
    f.detectChanges();
    expect(el().querySelector('h1')?.textContent).toBe('Second');
  });

  it('says so when read-aloud is not available', () => {
    speech.available.set(false);
    open([story], 2);
    expect(el().textContent).toContain('Sound is not working');
  });

  it('says which step this is and keeps Read aloud with the words (#148)', () => {
    open([story, story, story]);
    const where = () => el().querySelector('.where')?.textContent;
    expect(where()).toBe('Step 1 of 3');
    tap('Next');
    expect(where()).toBe('Step 2 of 3');
    expect(button('🔊 Read aloud').closest('.bubble')).not.toBeNull();
    expect(el().querySelector('[aria-live] button')).toBeNull();
  });

  it('offers Try again when the mission does not load', () => {
    create();
    http.expectOne(URL).flush(null, { status: 500, statusText: 'Error' });
    f.detectChanges();
    expect(el().querySelector('[role="alert"]')).not.toBeNull();
    tap('Try again');
    http.expectOne(URL).flush({ code: CODE, chapterCode: 'NCERT.TB5.C01', title: 'T', minutes: 4, done: false, points: 15, playedSteps: 0, steps: [story] });
    f.detectChanges();
    expect(robot()).toBe('Hello there!');
  });
});

describe('Mission helpers', () => {
  it('says fractions and signs in words', () => {
    expect(spoken('9/4 = 2 1/4')).toBe('9 over 4 equals 2 and 1 over 4');
    expect(spoken('1/4 + 1/4 = 2/4')).toBe('1 over 4 plus 1 over 4 equals 2 over 4');
    expect(spoken('6 × 7 = 42, 80 − 24 = 56')).toBe('6 times 7 equals 42, 80 minus 24 equals 56');
  });

  it('gives a way to think for every rows sum', () => {
    expect(thinkSum(70, 21, true)).toBe('Take 20 away from 70 first. Then take away 1 more.');
    expect(thinkSum(60, 24, false)).toBe('Add the tens first: 60 + 20 = 80. Then add 4.');
    expect(thinkSum(50, 20, false)).toBe('Start at 50 and add 20.');
    expect(thinkRows(4, 6)).toBe('2 rows of 6 make 12. Double it.');
    expect(thinkRows(2, 24)).toBe('1 row of 24 makes 24. Double it.');
  });

  it('draws things measured in the same unit to one scale', () => {
    const m = (unitName: string, length: number): MissionStep =>
      ({ kind: 'measure', say: '', done: '', thing: 'x', unit: '✋', unitName, length });
    const steps = [m('hands', 6), m('hands', 3), m('big hands', 5)];
    expect(steps.map((s) => thingScale(s, steps))).toEqual([1, 0.5, 1]);
  });

  it('never starts in the right order', () => {
    for (let i = 0; i < 50; i++) {
      const out = mixed([1, 2, 3]);
      expect(out).not.toEqual([1, 2, 3]);
      expect([...out].sort()).toEqual([1, 2, 3]);
    }
  });
});
