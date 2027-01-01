import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { Topic } from '../../core/api/topic.service';
import { MenuService } from '../../core/menu/menu.service';
import { comeBack, TopicPage } from './topic-page';

/** Synthetic data only. */
const TOPIC: Topic = { skillCode: 'M.TIME', title: 'Clock', subject: 'MATHS', ready: true, canPractise: true, mastery: 0, state: 'NEW',
  next: 'LESSON', tryFirst: [{ skillCode: 'M.COUNT', title: 'Count to 12', ready: true, mastery: 0, state: 'NEW' }],
  lessons: [{ code: 'M.TIME.L1', number: 1, title: 'Big hand', minutes: 4, done: true, points: 0 },
    { code: 'M.TIME.L2', number: 2, title: 'Small hand', minutes: 4, done: false, points: 15 }] };

describe('Topic page (docs#190)', () => {
  let http: HttpTestingController;
  let go: string[];
  const menu = { subject: signal<string | null>(null) };

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([]),
      { provide: MenuService, useValue: menu }] });
    http = TestBed.inject(HttpTestingController);
    go = [];
    TestBed.inject(Router).navigateByUrl = (url) => { go.push(String(url)); return Promise.resolve(true); };
  });
  afterEach(() => {
    http.verify();
    delete document.documentElement.dataset['band'];
  });

  function open(topic: Topic | null, status = 200, grade = 5, q: string | undefined = 'clok') {
    const f = TestBed.createComponent(TopicPage);
    f.componentRef.setInput('code', 'M.TIME');
    f.componentRef.setInput('q', q);
    f.detectChanges();
    http.expectOne('/api/v1/me/skills').flush({ grade, skills: [] });
    const read = http.expectOne('/api/v1/me/topics/M.TIME');
    if (status === 200) read.flush(topic);
    else read.flush(null, { status, statusText: 'Error' });
    f.detectChanges();
    return f.nativeElement as HTMLElement;
  }
  const links = (el: HTMLElement) => [...el.querySelectorAll('a')].map((a) => a.getAttribute('href'));

  it.each([['clok', '/find/english?q=clok'], ['', '/english']])('goes back from an English topic searched with "%s" to %s (#209)', (q, back) => {
    expect(links(open({ ...TOPIC, subject: 'ENGLISH' }, 200, 5, q))[0]).toBe(back);
  });

  it('leads to the first lesson not done, with practice, lessons and an easier topic', () => {
    const el = open(TOPIC);
    expect(el.querySelector('.start')!.getAttribute('href')).toBe('/mission/M.TIME.L2');
    expect(links(el)).toContain('/play/skill/M.TIME?topic=true&q=clok');
    expect(links(el)).toContain('/topic/M.COUNT?q=clok');
    expect(links(el)[0]).toBe('/find/maths?q=clok');
    expect(el.querySelectorAll('app-mission-path li')).toHaveLength(2);
    expect(menu.subject()).toBe('MATHS');
  });

  it('shows how well it is known and makes Practise the main button when the API says so', () => {
    const el = open({ ...TOPIC, next: 'PRACTISE', state: 'LEARNING', mastery: 55, tryFirst: [] });
    expect(el.querySelector('[role=progressbar]')!.getAttribute('aria-valuenow')).toBe('55');
    expect(el.querySelector('.start')!.textContent).toBe('Practise');
    expect(el.textContent).not.toContain('Too hard');
  });

  it('says when to come back', () => {
    const nextReviewAt = new Date(Date.now() + 86_400_000).toISOString();
    expect(open({ ...TOPIC, next: 'COME_BACK', state: 'LEARNING', mastery: 85, nextReviewAt }).textContent).toContain('Come back tomorrow to master it');
  });

  it('says when it is mastered', () => {
    const el = open({ ...TOPIC, next: 'DONE', state: 'MASTERED', mastery: 90 });
    expect(el.textContent).toContain('You have mastered this topic!');
    expect(el.querySelector('.start')).toBeNull();
  });

  it('has only lessons when there is nothing to practise', () => {
    const el = open({ ...TOPIC, canPractise: false });
    expect(el.querySelector('[role=progressbar]')).toBeNull();
    expect(el.textContent).not.toContain('Practise');
  });

  it('starts nothing on a topic that is not ready', () => {
    const el = open({ ...TOPIC, ready: false, canPractise: false, next: undefined, lessons: [], tryFirst: [] });
    expect(el.textContent).toContain('coming soon');
    expect(links(el)).toEqual(['/find/maths?q=clok']);
  });

  it('can be read aloud by Junior', () => {
    expect(open(TOPIC, 200, 2).textContent).toContain('Read aloud');
  });

  it('goes Home for a topic the child does not have', () => {
    open(null, 404);
    expect(go).toEqual(['/']);
  });

  it('offers Try again when it does not load', () => {
    expect(open(null, 500).querySelector('[role=alert]')).not.toBeNull();
  });

  it('names the day to come back', () => {
    const now = new Date(2026, 2, 2, 12); // a Monday
    const at = (day: number, hour = 9) => new Date(2026, 2, day, hour).toISOString();
    expect(comeBack(at(2, 20), now)).toBe('later today');
    expect(comeBack(at(3), now)).toBe('tomorrow');
    expect(comeBack(at(7), now)).toBe('on Saturday');
    expect(comeBack(at(9), now)).toBe('on 9 March');
    expect(comeBack(undefined, now)).toBe('soon');
  });
});
