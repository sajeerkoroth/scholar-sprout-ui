import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { SpeechService } from '../../core/speech/speech.service';
import { English } from './english';

/** Synthetic data only. */
const skill = (code: string, grade: number, gradeTo?: number) => ({ code, title: `Title ${code}`, subject: code[0] === 'E' ? 'ENGLISH' : 'MATHS', grade, gradeTo });
const known = (skillCode: string, state = 'NEW', nextReviewAt?: string, playable = true) => ({ skillCode, mastery: 24, state, nextReviewAt, playable, atoms: [] });
const story = (partsDone: number) => ({ code: 'E.PASSAGE.A', title: 'A test story', level: 'R1', cover: { type: 'image', url: '/api/v1/media/a', alt: 'a' }, parts: 2, partsDone });
const SKILLS = [skill('E.GRAM.NOUNS', 2, 3), skill('E.GRAM.TENSES', 3, 5), skill('E.GRAM.SOON', 5), skill('E.READ.LITERAL', 2, 5),
  skill('E.SPELL.CVC', 1), skill('E.VOC.ALPHA', 5), skill('M.ADD', 5)];
const MASTERY = [known('E.GRAM.NOUNS', 'RUSTY', '2026-12-20T00:00:00Z'), known('E.GRAM.TENSES', 'DUE', '2026-12-10T00:00:00Z'),
  known('E.READ.LITERAL', 'DUE', '2026-12-01T00:00:00Z', false), known('E.SPELL.CVC'), known('M.ADD', 'DUE', '2026-11-01T00:00:00Z')];
const LESSONS = { next: 'E.VOC.ALPHA.L1', topics: [{ skillCode: 'E.VOC.ALPHA', title: 'ABC', lessons: [
  { code: 'E.VOC.ALPHA.L1', number: 1, title: 'ABC order', minutes: 4, done: false, points: 15 }] }] };

describe('English page (#209)', () => {
  let http: HttpTestingController;
  let went: string[];

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])] });
    http = TestBed.inject(HttpTestingController);
    went = [];
    TestBed.inject(Router).navigateByUrl = (url) => { went.push(String(url)); return Promise.resolve(true); };
  });
  afterEach(() => {
    http.verify({ ignoreCancelled: true }); // the other parts, when the grade cannot be read
    delete document.documentElement.dataset['band'];
  });

  interface Answers { grade?: number; skills?: object[]; mastery?: object[] | null; lessons?: object; stories?: object; books?: object[] }
  const answer = ({ grade = 5, skills = SKILLS, mastery = MASTERY, lessons = { topics: [] }, stories = { passages: [] }, books = [] }: Answers) => {
    http.expectOne('/api/v1/me/mastery').flush(mastery && { skills: mastery }, mastery ? {} : { status: 500, statusText: 'Error' });
    http.expectOne('/api/v1/me/lessons/ENGLISH').flush(lessons);
    http.expectOne('/api/v1/me/passages').flush(stories);
    http.expectOne('/api/v1/me/books').flush(books);
    http.expectOne('/api/v1/me/skills').flush({ grade, skills });
  };
  const open = (answers: Answers = {}) => {
    const f = TestBed.createComponent(English);
    f.detectChanges();
    answer(answers);
    f.detectChanges();
    return { f, el: f.nativeElement as HTMLElement };
  };
  const headings = (el: HTMLElement) => [...el.querySelectorAll('h2')].map((h) => h.textContent);
  const hrefs = (el: ParentNode, css = 'a') => [...el.querySelectorAll(css)].map((a) => a.getAttribute('href'));

  it('shows the parts in order, own topics first and easier ones under More, and leaves out what has nothing', () => {
    const { el } = open({ lessons: LESSONS, stories: { next: 'E.PASSAGE.A', passages: [story(1)] }, books: [{ subject: 'ENGLISH' }] });
    expect(headings(el)).toEqual(['Next for you', 'Read', 'Sounds and spelling', 'Grammar', 'Words', 'My English book']);
    const grammar = el.querySelector('[aria-labelledby=grammar-title]')!;
    expect(hrefs(grammar)).toEqual(['/topic/E.GRAM.TENSES', '/topic/E.GRAM.NOUNS']);
    expect(hrefs(grammar, 'details a')).toEqual(['/topic/E.GRAM.NOUNS']);
    expect(grammar.querySelector('details')!.open).toBe(false);
    expect(el.querySelector<HTMLDetailsElement>('[aria-labelledby=sounds-title] details')!.open).toBe(true); // nothing else there
    expect(hrefs(el)).toContain('/topic/E.VOC.ALPHA'); // a lesson and no questions
    expect(hrefs(el)).toContain('/my-book/english');
    expect(el.textContent).not.toMatch(/E\.GRAM\.SOON|E\.READ\.LITERAL|M\.ADD/);
    expect(el.querySelector('.tap')).toBeNull(); // Explorer reads
  });

  it('offers the next lesson, else the next story, else the topic that has waited longest', () => {
    const stories = { next: 'E.PASSAGE.A', passages: [story(1)] };
    expect(hrefs(open({ lessons: LESSONS, stories }).el, '.start')).toEqual(['/mission/E.VOC.ALPHA.L1']);
    expect(hrefs(open({ stories }).el, '.start')).toEqual(['/story/E.PASSAGE.A/2']);
    expect(hrefs(open({ stories: { passages: [story(2)] } }).el, '.start')).toEqual(['/topic/E.GRAM.TENSES']);
    expect(open({ mastery: [known('E.SPELL.CVC')] }).el.querySelector('.start')).toBeNull();
  });

  it('gives Junior a button for each part, and reads nothing before it is tapped', () => {
    const speech = TestBed.inject(SpeechService);
    speech.available.set(true); // jsdom has no speech
    const said: string[] = [];
    speech.speak = (text) => said.push(text);
    const { el } = open({ grade: 2, stories: { next: 'E.PASSAGE.A', passages: [story(0)] } });
    expect(el.querySelectorAll('.head .tap')).toHaveLength(headings(el).length);
    expect(said).toEqual([]);
    el.querySelector<HTMLElement>('[aria-label="Read Grammar aloud"]')!.click();
    el.querySelector<HTMLElement>('[aria-label="Read Next for you aloud"]')!.click();
    expect(said).toEqual(['Grammar. Title E.GRAM.NOUNS. Title E.GRAM.TENSES.', 'Next for you. Read. A test story']);
  });

  it('shows the rest when one part does not load, and reads all again', () => {
    const { f, el } = open({ mastery: null, stories: { passages: [story(2)] } });
    expect(headings(el)).toEqual(['Read']);
    expect(el.querySelector('[role=alert]')?.textContent).toContain('did not load');
    el.querySelector<HTMLElement>('main > button')!.click();
    answer({});
    f.detectChanges();
    expect(headings(el)).toContain('Grammar');
    expect(el.querySelector('[role=alert]')).toBeNull();
  });

  it('says so when there is nothing, and goes Home when it is not for this user', () => {
    expect(open({ mastery: [] }).el.textContent).toContain('Nothing here yet');
    TestBed.createComponent(English).detectChanges();
    http.expectOne('/api/v1/me/skills').flush(null, { status: 403, statusText: 'Forbidden' });
    expect(went).toEqual(['/']);
  });
});
