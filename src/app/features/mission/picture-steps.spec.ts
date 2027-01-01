import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { MissionPicture, MissionStep } from '../../core/api/mission.service';
import { SpeechService } from '../../core/speech/speech.service';
import { MissionPage } from './mission';

/** The steps of the Science picture lessons, played in the mission page. */
describe('Picture lesson steps (#183)', () => {
  window.scrollTo = () => {}; // not in jsdom
  let f: ComponentFixture<MissionPage>;
  let http: HttpTestingController;
  let spoken: string[];
  const pic = (n: string, caption?: string): MissionPicture => ({ type: 'image', url: `/api/v1/media/${n}`, alt: `Picture ${n}`, caption });
  const recap: MissionStep = { kind: 'recap', say: 'Bye.' };
  const el = () => f.nativeElement as HTMLElement;
  const activity = () => el().querySelector('.activity')!;
  const button = (text: string) => {
    const b = [...el().querySelectorAll('button')].find((x) => x.textContent!.replace('✓', '').trim() === text);
    if (!b) throw new Error(`no button "${text}" in: ${el().textContent}`);
    return b;
  };
  const tap = (text: string) => {
    button(text).click();
    f.detectChanges();
  };
  const says = () => el().querySelector('.says')?.textContent;
  const nextOpen = () => !el().querySelector<HTMLButtonElement>('.bar button')!.disabled;
  /** The picture showing on the stage. */
  const shown = () => el().querySelector('app-mission-frames .on img')?.getAttribute('alt');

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
    vi.useRealTimers();
    delete document.documentElement.dataset['band'];
  });

  const open = (steps: MissionStep[], grade = 5) => {
    f = TestBed.createComponent(MissionPage);
    f.componentRef.setInput('code', 'S.A.L1');
    f.detectChanges();
    http.expectOne('/api/v1/me/skills').flush({ grade, skills: [] });
    http.expectOne('/api/v1/me/missions/S.A.L1').flush({ code: 'S.A.L1', skillCode: 'S.A', title: 'T', minutes: 4, done: false, points: 15, playedSteps: 0, steps });
    f.detectChanges();
  };
  const guess: MissionStep = { kind: 'guess', say: 'Where did it go?', done: 'Good guess!',
    options: [{ id: 'air', text: 'Into the air', pic: pic('up') }, { id: 'ground', text: 'Into the ground', pic: pic('down') }] };

  it('watch: plays the stages after the tap, and can be watched again', () => {
    vi.useFakeTimers();
    open([{ kind: 'watch', say: 'Look.', button: 'Go to lunch time', frames: [pic('big'), pic('small'), pic('dry', 'All dry.')], done: 'It is gone!' }, recap], 2);
    const wait = (ms: number) => { vi.advanceTimersByTime(ms); f.detectChanges(); };
    expect(shown()).toBe('Picture big');
    tap('Go to lunch time');
    expect(shown()).toBe('Picture small');
    expect(button('Go to lunch time').disabled).toBe(true);
    wait(1500);
    expect([shown(), nextOpen()]).toEqual(['Picture dry', false]);
    wait(1500);
    expect([says(), nextOpen()]).toEqual(['It is gone!', true]);
    tap('🔊 Read aloud');
    expect(spoken).toEqual(['It is gone! All dry.']);
    tap('Watch again');
    expect(shown()).toBe('Picture big');
    wait(4500);
    expect(shown()).toBe('Picture dry');
    expect(spoken).toHaveLength(1);
  });

  it('guess: no guess is wrong, it can be changed, and later steps show it and end with it', () => {
    open([guess,
      { kind: 'why', say: 'Look closely.', frames: [{ pic: pic('1'), say: 'It warms up.' }, { pic: pic('2'), say: 'It goes up.', label: 'water vapour' }],
        endings: [{ guess: 'air', say: 'You were right!' }, { guess: 'ground', say: 'Not this time.' }] }, recap]);
    expect(nextOpen()).toBe(false);
    tap('Into the ground');
    expect([says(), nextOpen()]).toEqual(['Good guess!', true]);
    tap('Into the air');
    expect(button('Into the air').getAttribute('aria-pressed')).toBe('true');
    expect(button('Into the ground').getAttribute('aria-pressed')).toBe('false');
    tap('Next');
    expect(activity().textContent).toContain('Your guess: Into the air');
    expect(shown()).toBe('Picture 1');
    tap('Look closely');
    expect([says(), nextOpen()]).toEqual(['It warms up.', false]);
    tap('What next?');
    expect([says(), shown(), nextOpen()]).toEqual(['It goes up. You were right!', 'Picture 2', true]);
    expect(activity().querySelector('.word')?.textContent).toBe('water vapour');
    tap('Next');
    expect(el().textContent).not.toContain('Your guess');
  });

  it('why: ends without the guess when the child came back later and has none', () => {
    open([{ kind: 'why', say: 'Look closely.', frames: [{ pic: pic('1'), say: 'One.' }, { pic: pic('2'), say: 'Two.' }], endings: [{ guess: 'air', say: 'Right!' }] }, recap]);
    tap('Look closely');
    tap('What next?');
    expect(says()).toBe('Two.');
    expect(el().textContent).not.toContain('Your guess');
  });

  it('try: shows each result with its sentence, and is done when all are tried', () => {
    open([{ kind: 'try', say: 'Pick a sun.', done: 'Hotter is faster!', choices: [
      { text: 'Cloudy', pic: pic('c'), result: pic('full'), reply: 'Nearly all left.' }, { text: 'Hot', result: pic('gone', 'After one hour.'), reply: 'All gone.' }] }, recap], 2);
    expect(shown()).toBeUndefined();
    tap('Hot');
    expect([says(), shown(), nextOpen()]).toEqual(['All gone.', 'Picture gone', false]);
    tap('Hot');
    expect(nextOpen()).toBe(false);
    tap('Cloudy');
    expect([says(), shown(), nextOpen()]).toEqual(['Nearly all left. Hotter is faster!', 'Picture full', true]);
    tap('Hot'); // to look again
    expect(says()).toBe('All gone.');
    tap('🔊 Read aloud');
    expect(spoken.at(-1)).toBe('All gone. After one hour.');
  });

  it('meet: shows the photo and sentence of each, and is done when all are seen', () => {
    open([{ kind: 'meet', say: 'Tap a planet.', done: 'You met them all!', things: [
      { text: 'Mars', pic: pic('m'), photo: pic('mars'), say: 'It is red.' }, { text: 'Venus', pic: pic('v'), photo: pic('venus', 'A radar map.'), say: 'It is hot.' }] }, recap], 2);
    tap('Mars');
    expect([says(), shown(), nextOpen()]).toEqual(['It is red.', 'Picture mars', false]);
    tap('Venus');
    expect([says(), nextOpen()]).toEqual(['It is hot. You met them all!', true]);
    tap('🔊 Read aloud');
    expect(spoken.at(-1)).toBe('It is hot. You met them all! A radar map.');
  });

  it('sort: a wrong group gets a hint and another try', () => {
    open([{ kind: 'sort', say: 'Put them in groups.', done: 'All sorted!', groups: [{ id: 'dry', text: 'Keeps dry' }, { id: 'wet', text: 'Gets wet' }],
      things: [{ text: 'Coat', pic: pic('coat'), group: 'dry', hint: 'It is plastic.' }, { text: 'Sock', pic: pic('sock'), group: 'wet', hint: 'It is cloth.' }] }, recap], 2);
    tap('🔊 Read aloud');
    expect(spoken).toEqual(['Put them in groups. Coat.']);
    tap('Gets wet');
    expect([says(), el().querySelector('.thing')?.textContent]).toEqual(['It is plastic.', 'Coat']);
    tap('Keeps dry');
    expect(says()).toBe('Yes! Coat: Keeps dry. Next: Sock.');
    expect(button('Keeps dry').querySelector('.in img')?.getAttribute('alt')).toBe('Picture coat');
    tap('Gets wet');
    expect([says(), nextOpen()]).toEqual(['All sorted!', true]);
    expect(button('Gets wet').disabled).toBe(true);
  });

  it('order: takes pictures, with a reply after each', () => {
    open([{ kind: 'order', say: 'Closest first.', done: 'You built it!', items: [
      { text: 'Mercury', pic: pic('1'), reply: 'The closest!' }, { text: 'Venus', pic: pic('2') }, { text: 'Earth', pic: pic('3'), reply: 'Our home.' }] }, recap]);
    expect(activity().querySelectorAll('.tile img')).toHaveLength(3);
    tap('Venus');
    expect(says()).toBe('Not that one yet. Try another one.');
    tap('Mercury');
    expect(says()).toBe('The closest!');
    tap('Venus');
    tap('Earth');
    expect([says(), nextOpen()]).toEqual(['Our home. You built it!', true]);
  });

  it('recap: has a card to try at home, read aloud with the words', () => {
    open([{ kind: 'recap', say: 'That is all.', home: { todo: ['Fill a glass.', 'Look each day.'], pic: pic('glass') } }], 2);
    expect(activity().querySelector('h2')?.textContent).toBe('Try it at home');
    expect([...activity().querySelectorAll('li')].map((l) => l.textContent)).toEqual(['Fill a glass.', 'Look each day.']);
    tap('🔊 Read aloud');
    expect(spoken).toEqual(['That is all. Try it at home. Fill a glass. Look each day.']);
  });
});
