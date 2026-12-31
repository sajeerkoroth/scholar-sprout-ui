import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TopicSummary } from '../../core/api/topic.service';
import { Find } from './find';

/** Synthetic data only. */
const topic = (skillCode: string, title: string, more: Partial<TopicSummary> = {}): TopicSummary =>
  ({ skillCode, title, ready: true, mastery: 0, state: 'NEW', ...more });
const START = [topic('M.ONE', 'Topic one', { state: 'LEARNING', mastery: 40 })];
const FOUND = [topic('M.TIME', 'Clock'), topic('M.LATER', 'Clock puzzles', { ready: false }), topic('M.OLD', 'Hours', { state: 'RUSTY', mastery: 60 })];

describe('Find a topic (docs#190)', () => {
  let http: HttpTestingController;
  let harness: RouterTestingHarness;

  beforeEach(async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(),
      provideRouter([{ path: 'find/:subject', component: Find }, { path: '**', children: [] }], withComponentInputBinding())] });
    http = TestBed.inject(HttpTestingController);
    harness = await RouterTestingHarness.create();
  });
  afterEach(() => {
    vi.useRealTimers();
    http.verify();
    delete document.documentElement.dataset['band'];
  });

  const el = () => harness.routeNativeElement!;
  const text = () => el().textContent!.replace(/\s+/g, ' ');
  const settle = async (ms = 0) => { await vi.advanceTimersByTimeAsync(ms); harness.detectChanges(); };
  const url = (subject: string, q?: string) => `/api/v1/me/subjects/${subject}/topics${q ? `?q=${encodeURIComponent(q)}` : ''}`;

  async function open(address = '/find/maths', grade = 5, first = url('MATHS'), topics = START) {
    await harness.navigateByUrl(address);
    await settle(1);
    http.expectOne('/api/v1/me/skills').flush({ grade, skills: [] });
    http.expectOne(first).flush({ topics });
    await settle();
  }
  async function type(value: string) {
    const box = el().querySelector('input')!;
    box.value = value;
    box.dispatchEvent(new Event('input'));
    await settle(100);
  }

  it('starts with topics to pick, so nothing needs typing', async () => {
    await open();
    expect(text()).toContain('Pick one to start');
    expect(el().querySelector('li a')!.getAttribute('href')).toBe('/topic/M.ONE');
    expect(text()).toContain('Started');
  });

  it('asks once the child stops typing, and shows ready, rusty and coming topics', async () => {
    await open();
    await type('cl');
    await type('clok');
    http.expectNone(url('MATHS', 'cl'));
    await settle(300);
    http.expectOne(url('MATHS', 'clok')).flush({ topics: FOUND });
    await settle(1);
    expect(text()).toContain('3 topics');
    const rows = [...el().querySelectorAll('li')];
    expect(rows[0].querySelector('a')!.getAttribute('href')).toBe('/topic/M.TIME?q=clok');
    expect(rows[1].querySelector('a')).toBeNull();
    expect(rows[1].textContent).toContain('Coming soon');
    expect(rows[2].textContent).toContain('Rusty');
    expect(TestBed.inject(Router).url).toBe('/find/maths?q=clok');
  });

  it('one letter is not a search, one number is', async () => {
    await open();
    await type('c');
    await settle(300);
    http.expectOne(url('MATHS')).flush({ topics: START });
    await type('7');
    await settle(300);
    http.expectOne(url('MATHS', '7')).flush({ topics: [] });
    await settle();
    expect(text()).toContain('Nothing found for “7”');
  });

  it('opens with the words of the address, and keeps them in another subject', async () => {
    await open('/find/maths?q=clock', 5, url('MATHS', 'clock'), FOUND);
    expect(el().querySelector('input')!.value).toBe('clock');
    await harness.navigateByUrl('/find/science?q=clock');
    await settle(1);
    http.expectOne(url('SCIENCE', 'clock')).flush({ topics: [] });
    await settle();
    expect(text()).toContain('Nothing found');
  });

  it('says so when a subject has nothing ready', async () => {
    await open('/find/science', 5, url('SCIENCE'), []);
    expect(text()).toContain('No Science topics are ready yet');
  });

  it('offers Try again, and still answers the next word', async () => {
    await open();
    await type('area');
    await settle(300);
    http.expectOne(url('MATHS', 'area')).flush(null, { status: 500, statusText: 'Error' });
    await settle();
    expect(el().querySelector('[role=alert]')).not.toBeNull();
    [...el().querySelectorAll('button')].find((b) => b.textContent === 'Try again')!.click();
    await settle(1);
    http.expectOne(url('MATHS', 'area')).flush({ topics: FOUND });
    await settle();
    expect(text()).toContain('3 topics');
  });

  it('reads each topic aloud for Junior only', async () => {
    await open('/find/maths', 2);
    expect(el().querySelector('[aria-label="Read Topic one aloud"]')).not.toBeNull();
  });

  it('goes Home for an unknown subject', async () => {
    await harness.navigateByUrl('/find/history');
    await settle(1);
    expect(TestBed.inject(Router).url).toBe('/');
  });
});
