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
  stopped = 0;
  stop() { this.stopped++; }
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

  it('shows a picture with its alt text and caption, and reads the caption after the words (#182)', () => {
    const image = (n: number, caption?: string) => ({ type: 'image' as const, url: `/api/v1/media/${n}`, alt: `Picture ${n}`, caption });
    open([
      { kind: 'story', say: 'Here is Venus.', pics: [image(1, 'A radar map.'), image(2)] },
      { kind: 'choose', say: 'Which is it?', options: [{ text: 'A', right: true, reply: 'Yes!', pics: [image(3, 'The answer.')] },
        { text: 'B', right: false, reply: 'Not yet.' }] },
      { kind: 'shade', say: 'Colour as much.', parts: 4, target: 1, done: 'Well done!', match: image(4, 'A cake.') },
    ], 2);
    expect([...el().querySelectorAll('img')].map((i) => [i.getAttribute('src'), i.alt])).toEqual([['/api/v1/media/1', 'Picture 1'], ['/api/v1/media/2', 'Picture 2']]);
    expect([...el().querySelectorAll('figcaption')].map((c) => c.textContent)).toEqual(['A radar map.']);
    tap('🔊 Read aloud');
    tap('Next');
    tap('B');
    tap('A');
    tap('Next');
    expect(speech.spoken).toEqual(['Here is Venus. A radar map.', 'Which is it?', 'Not yet.', 'Yes! The answer.', 'Colour as much. A cake.']);
  });

  it('Stop goes back to the lessons from a topic lesson (#181)', () => {
    create(5);
    http.expectOne(URL).flush({ code: CODE, skillCode: 'S.MAT.WATER', title: 'T', minutes: 4, done: false, points: 15, playedSteps: 0, steps: [story] });
    f.detectChanges();
    tap('Stop');
    expect(go[0][0]).toEqual(['/lessons', 'science']);
  });

  it('the voice is off at the start for Junior too; on, it reads every step and reply until it is turned off (#204)', () => {
    const steps: MissionStep[] = [story, { kind: 'cut', say: 'Cut it.', done: 'Still 1/2!', parts: 2, shaded: 1, times: 2 }];
    open(steps, 2);
    expect(speech.spoken).toEqual([]);
    tap('🔊 Read aloud');
    tap('Next');
    tap('✂️ Cut');
    expect(speech.spoken).toEqual(['Hello there!', 'Cut it.', 'Still 1 over 2!']);
    const before = speech.stopped;
    tap('🔇 Stop reading');
    expect(speech.stopped).toBe(before + 1);
    el().querySelector<HTMLButtonElement>('.steps button')!.click(); // back to the first step
    f.detectChanges();
    expect(speech.spoken).toHaveLength(3);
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

  describe('egg box (#154)', () => {
    type Sum = Extract<MissionStep, { kind: 'garland' }>;
    const sum = (start: number, op: Sum['op'], change: number, help?: Sum['help']) =>
      open([{ kind: 'garland', say: 'Go!', done: 'Well done!', icon: '🥚', start, op, change, help }]);
    const eggs = (where: string) => el().querySelectorAll(`${where} .egg:not(.gone)`).length;
    const boxes = () => el().querySelectorAll('.boxes .box:not(.gone)').length;
    const egg = (i: number) => { el().querySelector<HTMLElement>(`[data-egg="${i}"]`)!.click(); f.detectChanges(); };
    const wait = () => { vi.runAllTimers(); f.detectChanges(); };
    beforeEach(() => vi.useFakeTimers());
    afterEach(() => vi.useRealTimers());

    it('adding: fills a box with 10 eggs, which becomes a ten and the small 1; mistakes get a way to think', () => {
      sum(27, 'add', 15);
      tap('No');
      expect(robot()).toBe('Count 7 and 5 together. Can they fill a box of 10?');
      tap('Yes');
      for (let i = 0; i < 9; i++) egg(i);
      egg(3); // out again
      expect([eggs('.tray'), eggs('.group'), boxes()]).toEqual([8, 4, 3]);
      egg(3);
      egg(11);
      expect(robot()).toBe('10 eggs! The box is full.');
      egg(9); // too late to move
      wait();
      expect([eggs('.group'), boxes()]).toEqual([2, 4]);
      expect(el().querySelector('.tray')).toBeNull();
      expect(sumCells()).toEqual(['|1|', '|2|7', '+|1|5', '||']);
      tap('1');
      expect(robot()).toContain('The 1 is your new ten');
      tap('2');
      tap('3');
      expect(robot()).toBe('Do not forget the small 1. It is a ten too!');
      expect(nextOpen()).toBe(false);
      tap('4');
      expect(robot()).toBe('Well done!');
      expect(sumCells()[3]).toBe('|4|2');
      expect(nextOpen()).toBe(true);
    });

    it('adding two small numbers starts with the box, and all the ones may go', () => {
      sum(7, 'add', 3);
      expect(buttons().some((b) => b.textContent === 'Yes')).toBe(false);
      for (let i = 0; i < 10; i++) egg(i);
      wait();
      expect(eggs('.group')).toBe(0);
      tap('0');
      tap('1');
      expect(sumCells()[3]).toBe('|1|0');
    });

    it('adding without a new ten', () => {
      sum(23, 'add', 14);
      for (let i = 0; i < 7; i++) egg(i);
      expect(robot()).toContain('the box is not full');
      tap('Yes');
      expect(robot()).toContain('Do you get to 10?');
      tap('No');
      tap('7');
      tap('4');
      expect(robot()).toContain('no new ten this time');
      tap('3');
      expect(sumCells()).toEqual(['||', '|2|3', '+|1|4', '|3|7']);
      expect(nextOpen()).toBe(true);
    });

    it('the box fills itself, and the child places the new ten', () => {
      sum(38, 'add', 24, 'watch');
      expect(el().querySelector<HTMLButtonElement>('.egg')!.disabled).toBe(true);
      tap('Yes');
      wait();
      expect([eggs('.group'), boxes()]).toEqual([2, 6]);
      tap('Above the ones');
      expect(robot()).toContain('That is the ones side');
      tap('Above the tens');
      expect(sumCells()[0]).toBe('|1|');
      tap('2');
      tap('6');
      expect(nextOpen()).toBe(true);
    });

    it('numbers only: the eggs come after two mistakes, or when asked', () => {
      sum(45, 'add', 37, 'numbers');
      expect(el().querySelector('.farm')).toBeNull();
      tap('Yes');
      tap('Above the tens');
      tap('5');
      expect(el().querySelector('.farm')).toBeNull();
      tap('6');
      expect([eggs('.group'), boxes()]).toEqual([2, 8]);
      tap('2');
      tap('8');
      expect(nextOpen()).toBe(true);
    });

    it('numbers only, taking away: the eggs show what is left', () => {
      sum(52, 'take', 28, 'numbers');
      tap('No');
      expect(sumCells()[0]).toBe('|4|12');
      tap('Show the eggs');
      expect([eggs('.ones'), boxes()]).toEqual([4, 4]);
      tap('4');
      tap('Take 2 boxes');
      tap('2');
      expect(nextOpen()).toBe(true);
    });

    it('taking away: too few loose eggs lead to opening a box', () => {
      sum(42, 'take', 15);
      tap('Yes');
      expect(robot()).toBe('Only 2 are loose, and we take 5. Is that enough?');
      tap('No');
      tap('Open box 4');
      expect(robot()).toContain('12 loose eggs');
      expect([eggs('.ones'), boxes()]).toEqual([12, 3]);
      expect(sumCells()[0]).toBe('|3|12');
      tap('Take 5 eggs');
      expect(eggs('.ones')).toBe(7);
      tap('3');
      expect(robot()).toContain('Take 5 from 12');
      tap('7');
      tap('Take 1 box');
      tap('3');
      expect(robot()).toContain('forgets that you opened a ten');
      tap('2');
      expect(sumCells()[3]).toBe('|2|7');
      expect(nextOpen()).toBe(true);
    });

    it('taking away: no tens to take, and none left', () => {
      sum(12, 'take', 9);
      tap('No');
      tap('Open box 1');
      tap('Take 9 eggs');
      tap('3');
      expect(sumCells()[3]).toBe('||3');
      expect(nextOpen()).toBe(true);
    });

    it('taking away without opening a box', () => {
      sum(47, 'take', 5);
      tap('Yes');
      tap('Take 5 eggs');
      tap('2');
      tap('4');
      expect(sumCells()).toEqual(['||', '|4|7', '−||5', '|4|2']);
    });

    it('stops its timers when the child leaves', () => {
      sum(8, 'add', 5);
      for (let i = 0; i < 10; i++) egg(i);
      const waiting = vi.getTimerCount();
      f.destroy();
      expect(vi.getTimerCount()).toBe(waiting - 3); // the lid, the slide and the new ten
    });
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

  describe('robot race and frog hops (#157)', () => {
    beforeEach(() => vi.useFakeTimers());
    afterEach(() => vi.useRealTimers());
    const wait = (ms = 2000) => { vi.advanceTimersByTime(ms); f.detectChanges(); };
    const play = (step: MissionStep, grade = 5) => open([step, { kind: 'recap', say: 'Well done.' }], grade);
    const fr = (run: number, parts: number) => ({ run, parts });

    it('race, where: both flags first, then the robots show where they stop; no guess is wrong', () => {
      play({ kind: 'race', say: 'Where?', done: 'Now what?', ask: 'where', races: [{ blue: fr(5, 8), yellow: fr(3, 7) }] });
      const flag = (i: number, v: string) => {
        const s = el().querySelectorAll<HTMLInputElement>('input[type="range"]')[i];
        s.value = v;
        s.dispatchEvent(new Event('input'));
        f.detectChanges();
      };
      flag(0, '20');
      expect(button('Run the race!').disabled).toBe(true);
      flag(1, '70');
      tap('Run the race!');
      expect(nextOpen()).toBe(false);
      wait();
      expect(robot()).toBe('Surprise! Blue went further. Now what?');
      expect(nextOpen()).toBe(true);
    });

    it('race, who: a wrong pick leads to a new race', () => {
      play({ kind: 'race', say: 'Who?', done: 'Easy!', ask: 'who', races: [{ blue: fr(4, 9), yellow: fr(7, 12) }, { blue: fr(5, 8), yellow: fr(4, 11) }] });
      tap('Blue 4/9');
      wait();
      expect(robot()).toContain('Look where they stopped.');
      expect(nextOpen()).toBe(false);
      tap('New race');
      expect(robot()).toContain('Blue runs 5/8.');
      tap('Blue 5/8');
      wait();
      expect(robot()).toBe('Yes! 5/8 is past the half, and 4/11 is before it. Easy!');
      expect(nextOpen()).toBe(true);
    });

    it('halves: says where a wrong one stops, counts each right one once', () => {
      play({ kind: 'halves', say: 'Find two.', done: 'What is the same?', find: 2 });
      tap('Run!');
      wait();
      expect(robot()).toBe('1/3 stops before the half. Can you share 3 parts into two equal groups?');
      tap('One part less in all');
      tap('Run!');
      wait();
      expect(robot()).toContain('Yes! 1/2 stops exactly on the half.');
      tap('Run!');
      wait();
      expect(robot()).toContain('you have it already');
      expect(nextOpen()).toBe(false);
      tap('One part more in all', 2);
      tap('One part more to run');
      tap('Run!');
      wait();
      expect(robot()).toBe('You found 1/2, 2/4! What is the same?');
      expect(nextOpen()).toBe(true);
    });

    it('sides: a question after the first mistake, the bar after the second', () => {
      play({ kind: 'sides', say: '5/9?', done: 'No picture needed.', fractions: [fr(5, 9), fr(4, 10)] });
      tap('Before half');
      expect(robot()).toContain('What is half of 9?');
      expect(el().querySelector('app-step-sides app-mission-pics')).toBeNull();
      tap('Before half');
      expect(robot()).toContain('Half of 9 is 4 and a bit.');
      expect(el().querySelector('app-step-sides app-mission-pics')).not.toBeNull();
      tap('Past half');
      wait();
      expect(robot()).toBe('Yes! Half of 9 is 4 and a bit, and 5 is more.');
      tap('Next one');
      tap('Before half');
      wait();
      expect(robot()).toBe('Yes! Half of 10 is 5, and 4 is less. No picture needed.');
      expect(nextOpen()).toBe(true);
    });

    it('hop: the big hop comes after five little ones', () => {
      play({ kind: 'hop', say: 'Hop!', done: 'Yum!', from: 27, to: 47, late: true }, 2);
      expect(() => button('Hop on 10')).toThrow();
      tap('Hop on 1', 5);
      expect(robot()).toContain('Here is a big hop.');
      tap('Hop on 10', 2);
      expect(robot()).toBe('Too far! The fly is on 47. Tap Undo.');
      expect(nextOpen()).toBe(false);
      tap('Undo');
      tap('Hop on 1', 5);
      expect(robot()).toBe('Yum!');
      expect(nextOpen()).toBe(true);
    });

    it('hop: with fewest, only the shortest way finishes the step', () => {
      play({ kind: 'hop', say: 'Hop!', done: 'Yum!', from: 34, to: 57, fewest: true }, 2);
      tap('Hop on 10');
      tap('Hop on 1', 13);
      expect(robot()).toContain('You caught it in 14 hops! Now start again and try with only 5.');
      expect(nextOpen()).toBe(false);
      tap('Start again');
      tap('Hop on 10', 2);
      tap('Hop on 1', 3);
      expect(robot()).toBe('Yum!');
      expect(nextOpen()).toBe(true);
    });

    it('hop: past the fly and back is the shortest way to 19 more', () => {
      play({ kind: 'hop', say: 'Hop!', done: 'Yum!', from: 28, to: 47, back: true }, 2);
      tap('Hop on 10');
      tap('Hop on 1', 9);
      expect(robot()).toContain('There is a way with only 3! Start again and try hopping past the fly');
      expect(nextOpen()).toBe(true);
      tap('Start again');
      tap('Hop on 10', 2);
      tap('Hop back 1');
      expect(robot()).toBe('Yum!');
    });

    it('land: the fly sits on the child\'s answer, and a mistake leads to a new sum', () => {
      play({ kind: 'land', say: 'Where?', done: 'Well done!', sums: [{ from: 45, change: 32 }, { from: 36, change: 42 }] }, 2);
      tap('8'); tap('7'); tap('Hop!');
      wait(5000);
      expect(robot()).toBe('Frog landed on 77. Your fly was on 87. That is 10 too far. Look at the tens. How many big hops did Frog do?');
      tap('Try a new one');
      tap('7'); tap('8'); tap('Hop!');
      wait(5000);
      expect(robot()).toBe('Yum! 36 + 40 = 76, and 2 more is 78. Well done!');
      expect(nextOpen()).toBe(true);
    });

    it('says nothing after the child has left', () => {
      play({ kind: 'sides', say: '5/9?', done: 'Done.', fractions: [fr(5, 9), fr(4, 10)] });
      tap('Past half');
      const waiting = vi.getTimerCount();
      f.destroy();
      expect(vi.getTimerCount()).toBeLessThan(waiting);
    });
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
