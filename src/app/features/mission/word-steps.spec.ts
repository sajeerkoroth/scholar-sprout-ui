import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { MissionStep } from '../../core/api/mission.service';
import { SpeechService } from '../../core/speech/speech.service';
import { MissionPage } from './mission';
import { cardMix } from './mission-text';

/** The lesson steps for words and sentences, played in the mission page. */
describe('Word lesson steps (#210)', () => {
  window.scrollTo = () => {}; // not in jsdom
  let f: ComponentFixture<MissionPage>;
  let http: HttpTestingController;
  let spoken: string[];
  const recap: MissionStep = { kind: 'recap', say: 'Bye.' };
  const el = () => f.nativeElement as HTMLElement;
  const texts = (selector: string) => [...el().querySelectorAll(selector)].map((b) => b.textContent!.trim());
  const tap = (text: string, within = '') => {
    const b = [...el().querySelectorAll<HTMLElement>(`${within} button`)].find((x) => x.textContent!.trim() === text);
    if (!b) throw new Error(`no button "${text}" in: ${el().textContent}`);
    b.click();
    f.detectChanges();
  };
  const says = () => el().querySelector('.says')?.textContent;
  const nextOpen = () => !el().querySelector<HTMLButtonElement>('.bar button')!.disabled;

  beforeEach(() => {
    spoken = [];
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([]),
        { provide: SpeechService, useValue: { available: signal(true), speak: (t: string) => spoken.push(t), prime() {}, stop() {} } }],
    });
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => {
    http.match((r) => r.method === 'PUT');
    http.verify();
    delete document.documentElement.dataset['band'];
  });

  const open = (step: MissionStep) => {
    f = TestBed.createComponent(MissionPage);
    f.componentRef.setInput('code', 'E.A.L1');
    f.detectChanges();
    http.expectOne('/api/v1/me/skills').flush({ grade: 2, skills: [] });
    http.expectOne('/api/v1/me/missions/E.A.L1').flush({ code: 'E.A.L1', skillCode: 'E.A', title: 'T', minutes: 4, done: false, points: 15, playedSteps: 0, steps: [step, recap] });
    f.detectChanges();
  };
  type Step<K> = Extract<MissionStep, { kind: K }>;
  const sort: Step<'sort'> = { kind: 'sort', say: 'ck or k?', done: 'All sorted!', groups: [{ id: 'ck', text: 'ck' }, { id: 'k', text: 'k' }],
    things: [{ text: 'duck', group: 'ck', hint: 'Look at the end.' }, { text: 'milk', group: 'k', hint: 'There is no c.' }] };
  const order: Step<'order'> = { kind: 'order', say: 'What is first?', done: 'A story!', items: [{ text: 'She wakes up.' }, { text: 'She eats.' }, { text: 'She goes to school.' }] };
  const build: Step<'build'> = { kind: 'build', say: 'Make a sentence.', cards: ['the', 'dog', 'is', 'barking'], end: '.', hint: 'Who is it about?', done: 'Well done!' };
  const spot: Step<'spot'> = { kind: 'spot', say: 'Tap the doing words.', done: 'You found them!', sentences: [
    { text: 'The girl [kicks] the ball.', hint: 'What does the girl do?' }, { text: '"[Run]," said the frog.', hint: 'What did the frog say?' }] };

  it('sort: takes words without pictures, and shows them in their group', () => {
    open(sort);
    tap('🔊 Read aloud');
    expect(spoken).toEqual(['ck or k? duck.']);
    expect(texts('.thing')).toEqual(['duck']);
    tap('k');
    expect(says()).toBe('Look at the end.');
    tap('ck');
    expect(says()).toBe('Yes! duck: ck. Next: milk.');
    expect(texts('.in .word')).toEqual(['duck']);
    tap('k');
    expect([says(), nextOpen()]).toEqual(['All sorted!', true]);
    expect(el().querySelector('.activity app-mission-pics')).toBeNull();
  });

  it('sort: does not say a card the child must read', () => {
    open({ ...sort, readCards: false });
    tap('🔊 Read aloud');
    tap('ck');
    expect(spoken).toEqual(['ck or k?', 'Yes! duck: ck.']);
  });

  it('sort: a sentence keeps its own full stop', () => {
    open({ ...sort, things: [{ text: 'Is it hot?', group: 'ck', hint: 'Hint.' }, { text: 'It is hot.', group: 'k', hint: 'Hint.' }] });
    tap('ck');
    expect(says()).toBe('Yes! ck. Next: It is hot.');
  });

  it('order: takes sentences, read in the order shown', () => {
    open(order);
    const shown = texts('.items button');
    expect(shown).not.toEqual(order.items.map((it) => it.text));
    expect(el().querySelector('.icon')).toBeNull();
    tap('🔊 Read aloud');
    expect(spoken).toEqual([`What is first? ${shown.join(' ')}`]);
    tap('She eats.');
    expect(says()).toBe('Not that one yet. Try another one.');
    for (const it of order.items) tap(it.text);
    expect([says(), nextOpen()]).toEqual(['A story!', true]);
  });

  it('build: a wrong sentence gets the hint and keeps its right beginning', () => {
    open(build);
    const shown = texts('.cards button');
    tap('🔊 Read aloud');
    expect(spoken).toEqual([`Make a sentence. ${shown.map((w) => `${w}.`).join(' ')}`]);
    for (const w of ['the', 'dog', 'barking', 'is']) tap(w, '.cards');
    expect([says(), nextOpen()]).toEqual(['Who is it about?', false]);
    expect(texts('.sentence button')).toEqual(['The', 'dog']);
    tap('dog', '.cards'); // used already
    expect(texts('.sentence button')).toEqual(['The', 'dog']);
    for (const w of ['is', 'barking']) tap(w, '.cards');
    expect([says(), nextOpen(), texts('.sentence')]).toEqual(['Well done!', true, ['The dog is barking.']]);
  });

  it('build: the voice switched on after a hint reads the cards too, but not once the sentence is right', () => {
    open(build);
    const cards = texts('.cards button').map((w) => `${w}.`).join(' ');
    for (const w of ['dog', 'the', 'is', 'barking']) tap(w, '.cards');
    tap('🔊 Read aloud');
    expect(spoken).toEqual([`Who is it about? ${cards}`]);
    tap('🔇 Stop reading');
    for (const w of build.cards) tap(w, '.cards');
    tap('🔊 Read aloud');
    expect(spoken.at(-1)).toBe('Well done!');
  });

  it('build: a placed card can be taken back, and the keyboard stays on it', () => {
    open(build);
    document.body.append(el());
    for (const w of ['dog', 'the']) tap(w, '.cards');
    tap('Dog', '.sentence');
    expect(texts('.sentence button')).toEqual(['The']);
    expect(document.activeElement?.textContent).toBe('dog');
    el().remove();
  });

  it('build: takes a second right order, and the same word on two cards', () => {
    open({ ...build, cards: ['the', 'cat', 'and', 'the', 'dog'], also: [['the', 'dog', 'and', 'the', 'cat']], end: '!' });
    const the = () => [...el().querySelectorAll<HTMLElement>('.cards button')].filter((b) => b.textContent === 'the');
    the()[1].click();
    tap('dog', '.cards');
    tap('and', '.cards');
    the()[0].click();
    tap('cat', '.cards');
    expect([says(), texts('.sentence')]).toEqual(['Well done!', ['The dog and the cat!']]);
  });

  it('build: a sentence that starts with a number gets no capital', () => {
    open({ ...build, cards: ['3', 'dogs', 'ran'] });
    for (const w of ['3', 'dogs', 'ran']) tap(w, '.cards');
    expect(texts('.sentence')).toEqual(['3 dogs ran.']);
  });

  it('build: never opens with the cards in a right order', () => {
    const step = { ...build, cards: ['a', 'b', 'a'], also: [['b', 'a', 'a']] };
    for (let i = 0; i < 200; i++) expect(cardMix(step).map((c) => step.cards[c]).join('')).toBe('aab');
  });

  it('spot: a wrong word gets the hint of its sentence, and signs are no part of a word', () => {
    open(spot);
    expect(texts('.sentence')[1].replace(/\s+/g, ' ')).toBe('"Run," said the frog.');
    tap('🔊 Read aloud');
    expect(spoken).toEqual(['Tap the doing words. The girl kicks the ball. "Run," said the frog.']);
    tap('ball');
    expect(says()).toBe('What does the girl do?');
    tap('frog');
    expect(says()).toBe('What did the frog say?');
    tap('kicks');
    tap('kicks');
    expect([says(), texts('.count'), nextOpen()]).toEqual(['Yes! 1 more to find.', ['Found 1 of 2'], false]);
    tap('Run');
    expect([says(), nextOpen()]).toEqual(['You found them!', true]);
    tap('ball');
    expect(says()).toBe('You found them!');
  });

  it('spot: the sentences are not read when reading them is the task', () => {
    open({ ...spot, readCards: false });
    tap('🔊 Read aloud');
    expect(spoken).toEqual(['Tap the doing words.']);
  });

  it('change: marks the changed letters, and is done when all have changed', () => {
    open({ kind: 'change', say: 'Tap each word.', done: 'Words change!', words: [
      { from: 'happy', to: 'happ[ier]', say: 'Happy, happier.' }, { from: 'go', to: '[went]', say: 'Go, went.' }] });
    tap('🔊 Read aloud');
    expect(spoken).toEqual(['Tap each word. happy. go.']);
    tap('happy');
    expect([says(), texts('.changed .to'), texts('mark'), nextOpen()]).toEqual(['Happy, happier.', ['happier'], ['ier'], false]);
    expect(el().querySelector('.changed')?.getAttribute('aria-label')).toBe('happy, now happier');
    tap('go');
    expect([says(), texts('mark'), nextOpen()]).toEqual(['Go, went. Words change!', ['ier', 'went'], true]);
  });
});
