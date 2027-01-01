import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { SpeechService } from '../../core/speech/speech.service';
import { Lessons } from './lessons';

/** The topic lessons of a subject (docs#181). */
describe('Lessons by topic (#181)', () => {
  let http: HttpTestingController;
  const went: string[] = [];
  const lesson = (code: string, number: number, done = false) => ({ code, number, title: `Lesson ${code}`, minutes: 4, done, points: done ? 0 : 15 });
  const TWO = { next: 'S.B.L1', topics: [
    { skillCode: 'S.A', title: 'Water', lessons: [lesson('S.A.L1', 1, true)] },
    { skillCode: 'S.B', title: 'Space', lessons: [lesson('S.B.L1', 1), lesson('S.B.L2', 2)] },
  ] };

  beforeEach(() => {
    went.length = 0;
    TestBed.configureTestingModule({
      imports: [Lessons],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    http = TestBed.inject(HttpTestingController);
    TestBed.inject(Router).navigateByUrl = (url) => {
      went.push(String(url));
      return Promise.resolve(true);
    };
  });
  afterEach(() => {
    http.verify();
    delete document.documentElement.dataset['band'];
  });

  const open = (subject = 'science', grade = 5) => {
    const f = TestBed.createComponent(Lessons);
    f.componentRef.setInput('subject', subject);
    f.detectChanges();
    http.match('/api/v1/me/skills').forEach((r) => r.flush({ grade, skills: [] }));
    return f;
  };
  const answer = (f: ReturnType<typeof open>, body: object | null, status = 200) => {
    http.expectOne('/api/v1/me/lessons/SCIENCE').flush(body, { status, statusText: String(status) });
    f.detectChanges();
    return f.nativeElement as HTMLElement;
  };

  it('shows each topic with its lessons, and marks only the one the API says is next', () => {
    const el = answer(open(), TWO);
    expect(el.querySelector('h1')?.textContent).toBe('Science lessons');
    expect([...el.querySelectorAll('h2')].map((h) => h.textContent)).toEqual(['Water', 'Space']);
    expect([...el.querySelectorAll('app-mission-path a')].map((a) => a.getAttribute('href')))
      .toEqual(['/mission/S.A.L1', '/mission/S.B.L1', '/mission/S.B.L2']);
    expect([...el.querySelectorAll('a.next')].map((a) => a.getAttribute('href'))).toEqual(['/mission/S.B.L1']);
    expect(el.querySelector('.aloud')).toBeNull(); // Explorer reads
  });

  it.each([['science', '/'], ['english', '/english']])('goes back from the %s lessons to %s (#209)', (subject, back) => {
    const f = open(subject);
    http.expectOne(`/api/v1/me/lessons/${subject.toUpperCase()}`).flush(TWO);
    f.detectChanges();
    expect((f.nativeElement as HTMLElement).querySelector('a.back')!.getAttribute('href')).toBe(back);
  });

  it('marks none when all are done, and says so when there are none', () => {
    expect(answer(open(), { topics: [TWO.topics[0]] }).querySelector('a.next')).toBeNull();
    expect(answer(open(), { topics: [] }).textContent).toContain('No lessons yet');
  });

  it('reads a topic aloud for Junior', () => {
    const speech = TestBed.inject(SpeechService);
    speech.available.set(true); // jsdom has no speech
    const said: string[] = [];
    speech.speak = (text) => said.push(text);
    answer(open('science', 2), TWO).querySelector<HTMLElement>('.aloud')!.click();
    expect(said).toEqual(['Water. Lesson 1. Lesson S.A.L1. Done.']);
  });

  it('tries again after a failure, and goes Home when it is not for this user or subject', () => {
    const f = open();
    const el = answer(f, null, 500);
    expect(el.querySelector('[role=alert]')?.textContent).toContain('went wrong');
    el.querySelector<HTMLElement>('button')!.click();
    http.match('/api/v1/me/skills').forEach((r) => r.flush({ grade: 5, skills: [] }));
    expect(answer(f, TWO).querySelectorAll('h2')).toHaveLength(2);
    answer(open(), null, 403);
    open('music');
    expect(went).toEqual(['/', '/']);
  });
});
