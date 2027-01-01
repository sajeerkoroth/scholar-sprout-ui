import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router, RouterOutlet, withComponentInputBinding } from '@angular/router';
import { routes } from '../../app.routes';
import { PointsService } from '../../core/api/points.service';
import { SpeechService } from '../../core/speech/speech.service';
import { paragraphs } from './story-text';

/** Synthetic test data only. */
const CODE = 'E.PASSAGE.TEST';
const ONE = `/api/v1/me/passages/${CODE}`;
const SESSIONS = '/api/v1/sessions';
const pic = (alt: string) => ({ type: 'image', url: `/api/v1/media/${alt}`, alt });
const story = {
  code: CODE, title: 'The test grove', level: 'R3', cover: pic('cover'),
  parts: [
    { done: false, pages: [{ picture: pic('p1'), text: [['A grove grew.', 'It was small.'], ['"Good!"']] }, { picture: pic('p2'), text: [['The grove was big.']] }] },
    { done: false, pages: [{ picture: pic('p3'), text: [['The end.']] }] },
  ],
  words: [{ word: 'grove', meaning: 'a small group of trees' }],
  credit: { text: 'By A. Test', licence: 'CC BY 4.0', sourceUrl: 'https://example.org/s', changes: 'cut' },
};

class FakeSpeech {
  readonly available = signal(true);
  spoken: string[] = [];
  speak(t: string) { this.spoken.push(t); }
  prime() {}
  stop() {}
}

@Component({ selector: 'app-host', imports: [RouterOutlet], template: '<router-outlet />' })
class Host {}

describe('Reading stories (#179)', () => {
  let f: ComponentFixture<Host>;
  let http: HttpTestingController;
  let speech: FakeSpeech;
  const el = () => f.nativeElement as HTMLElement;
  const text = () => el().textContent!.replace(/\s+/g, ' ');
  const button = (name: string) => [...el().querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent!.trim() === name);
  const tap = async (name: string) => {
    if (!button(name)) throw new Error(`no button "${name}" in: ${text()}`);
    button(name)!.click();
    f.detectChanges();
  };
  const go = async (url: string, grade = 5) => {
    await TestBed.inject(Router).navigateByUrl(url);
    f.detectChanges();
    http.match('/api/v1/me/skills').forEach((r) => r.flush({ grade, skills: [] }));
    f.detectChanges();
  };
  const reading = (wait = 0) => {
    http.expectOne(ONE).flush(story);
    http.expectOne({ method: 'POST', url: `${ONE}/parts/1/open` }).flush({ questionsInSeconds: wait });
    f.detectChanges();
  };

  beforeEach(() => {
    speech = new FakeSpeech();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter(routes, withComponentInputBinding()),
        { provide: SpeechService, useValue: speech }, { provide: PointsService, useValue: { points: signal(null), refresh() {} } }],
    });
    http = TestBed.inject(HttpTestingController);
    f = TestBed.createComponent(Host);
    f.detectChanges();
  });
  afterEach(() => {
    http.verify();
    delete document.documentElement.dataset['band'];
  });

  it('lists the stories and opens the part to read next', async () => {
    await go('/stories', 2);
    const one = { code: 'E.PASSAGE.A', title: 'A', level: 'R1', cover: pic('a'), parts: 1, partsDone: 1 };
    http.expectOne('/api/v1/me/passages').flush({ next: 'E.PASSAGE.B',
      passages: [one, { ...one, code: 'E.PASSAGE.B', title: 'B', parts: 2 }] });
    f.detectChanges();
    expect(el().querySelector('a.back')!.getAttribute('href')).toBe('/english');
    const [a, b] = [...el().querySelectorAll('a.story')];
    expect(a.getAttribute('href')).toBe('/story/E.PASSAGE.A/1');
    expect(a.textContent).toContain('Read it again');
    expect(b.getAttribute('href')).toBe('/story/E.PASSAGE.B/2');
    expect(b.textContent).toMatch(/Keep reading.*1 of 2 parts done/s);
  });

  it('reads the cover, the pages, a meaning and the credit, then opens the questions', async () => {
    await go(`/story/${CODE}/1`);
    reading();
    expect(text()).toContain('What do you think will happen?');
    await tap('Start reading');
    expect(text()).toContain('A grove grew. It was small.');
    expect(text()).toContain('Part 1 of 2 · Page 1 of 2');
    await tap('grove');
    expect(text()).toContain('grove: a small group of trees');
    await tap('🔊 Read aloud');
    expect(speech.spoken).toEqual(['grove. a small group of trees.', 'A grove grew. It was small. "Good!"']);
    await tap('Next');
    expect(text()).not.toContain('a small group of trees');
    expect(text()).toContain('By A. Test. Licence: CC BY 4.0. From: https://example.org/s. Changed: cut');
    expect(el().querySelector('a')).toBeNull(); // no link to another site
    const nav = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    await tap('Answer the questions');
    expect(nav).toHaveBeenCalledWith(['/play/passage', CODE, 1], { replaceUrl: true });
  });

  it('keeps the questions shut until there was time to read', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    try {
      await go(`/story/${CODE}/1`);
      reading(30);
      await tap('Start reading');
      await tap('Next');
      expect(button('Answer the questions')).toBeUndefined();
      expect(text()).toContain('Read the story once more!');
      await tap('Read again');
      expect(text()).toContain('Page 1 of 2');
      vi.advanceTimersByTime(30_000);
      await tap('Next');
      expect(button('Answer the questions')).toBeDefined();
      expect(button('Read again')).toBeUndefined();
    } finally {
      vi.useRealTimers();
    }
  });

  it('goes to the stories for a part that is not there, and says so for an unknown story', async () => {
    await go(`/story/${CODE}/7`);
    const nav = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    http.expectOne(ONE).flush(story);
    expect(nav).toHaveBeenCalledWith('/stories');
    nav.mockRestore();
    await go('/story/E.PASSAGE.NONE/1');
    http.expectOne('/api/v1/me/passages/E.PASSAGE.NONE').flush(null, { status: 404, statusText: 'Not found' });
    f.detectChanges();
    expect(text()).toContain('This story is not ready yet');
  });

  describe('questions', () => {
    const item = (slot: number) => ({ slot, type: 'MCQ', skillCode: 'E.READ.LITERAL', difficulty: 2, stem: { text: `Question ${slot + 1}?` },
      options: [{ id: '0', text: 'Yes it is' }, { id: '1', text: 'No it is not' }] });
    const session = { id: 's', kind: 'PASSAGE', passageCode: CODE, part: 1, skills: [], itemCount: 2, status: 'ACTIVE', startedAt: '2027-01-01T00:00:00Z', item: item(0) };
    const start = async () => {
      await go(`/play/passage/${CODE}/1`);
      http.expectOne(ONE).flush(story);
      const r = http.expectOne(SESSIONS);
      expect(r.request.body).toEqual({ kind: 'PASSAGE', passageCode: CODE, part: 1 });
      return r;
    };
    const answer = async (slot: number, correct: boolean, evidence: object) => {
      await tap('Yes it is');
      await tap('Check');
      http.expectOne(`${SESSIONS}/s/attempts`).flush({ attemptId: 'x', slot, correct, hintUsed: false, pointsAwarded: 0,
        feedback: { hint: 'Look again.', explanation: 'It says so.', correctAnswer: 'No it is not', evidence } });
      f.detectChanges();
    };

    it('looks back without losing the answer, and shows the proof after every answer', async () => {
      (await start()).flush(session);
      f.detectChanges();
      expect(el().querySelector('app-story-proof')).toBeNull();
      await tap('Yes it is');
      await tap('📖 Look back at the story');
      expect(text()).not.toContain('Question 1?');
      await tap('Next');
      expect(text()).toContain('The grove was big.');
      await tap('Back to the question');
      expect(el().querySelector('[aria-checked=true]')!.textContent).toContain('Yes it is');

      await answer(0, false, { page: 1, sentences: [2] });
      expect([...el().querySelectorAll('mark')].map((m) => m.textContent)).toEqual(['It was small.']);
      expect(el().querySelector('app-story-proof img')!.getAttribute('alt')).toBe('p1');
      expect(el().querySelector('app-story-proof')!.textContent).not.toContain('Good!'); // only the paragraph that proves it
      await tap('Next');
      http.expectOne(`${SESSIONS}/s/next`).flush(item(1));
      f.detectChanges();
      expect(el().querySelector('mark')).toBeNull();

      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
      try {
        await answer(1, true, { page: 2, sentences: [1] });
        vi.advanceTimersByTime(10_000); // a right answer waits too: there is a sentence to read
        http.expectNone(`${SESSIONS}/s/next`);
      } finally {
        vi.useRealTimers();
      }
      expect(el().querySelector('mark')!.textContent).toBe('The grove was big.');
      await tap('Next');
      http.expectOne(`${SESSIONS}/s/next`).flush(null, { status: 204, statusText: 'No content' });
      http.expectOne(`${SESSIONS}/s/finish`).flush({ id: 's', kind: 'PASSAGE', attempts: 2, correct: 1, complete: true, pointsAwarded: 3, bonusPoints: 0, skills: [], status: 'FINISHED' });
      f.detectChanges();
      expect(text()).toContain('Part done!');
      expect(button('One more')).toBeUndefined();
      expect([...el().querySelectorAll('a')].map((a) => [a.textContent, a.getAttribute('href')])).toEqual([['Read part 2', `/story/${CODE}/2`]]);
    });

    it('goes back to the story when the server says it is too early', async () => {
      const r = await start();
      const nav = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
      r.flush(null, { status: 409, statusText: 'Conflict' });
      expect(nav).toHaveBeenCalledWith(['/story', CODE, 1], { replaceUrl: true });
    });
  });

  it('marks a word once a page, whole words only, and counts sentences through the page', () => {
    const page = { picture: pic('x') as never, text: [['Groves and a Grove.', 'A grove again.'], ['Last.']] };
    const all = paragraphs(page, story.words, [3]);
    expect(all.flat().map((s) => s.pieces.filter((p) => p.word).map((p) => p.text))).toEqual([['Grove'], [], []]);
    expect(all.flat().map((s) => s.pieces.map((p) => p.text).join(''))).toEqual(page.text.flat());
    expect(all.flat().map((s) => s.marked)).toEqual([false, false, true]);
  });
});
