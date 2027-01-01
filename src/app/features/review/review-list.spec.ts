import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { MasteryState } from '../../core/api/mastery.service';
import { GradeBandService } from '../../core/band/grade-band.service';
import { SpeechService } from '../../core/speech/speech.service';
import { ReviewList } from './review-list';

/** Synthetic test data only. */
class FakeSpeech {
  readonly available = signal(true);
  readonly spoken: string[] = [];
  speak(text: string) {
    this.spoken.push(text);
  }
  stop() {}
}

const skill = (code: string) => ({ code, title: `Title ${code}`, subject: 'MATHS', grade: 2 });
const mastery = (skillCode: string, state: MasteryState, nextReviewAt?: string) =>
  ({ skillCode, mastery: 50, state, nextReviewAt, atoms: [] });

describe('ReviewList (#54)', () => {
  let f: ComponentFixture<ReviewList>;
  let speech: FakeSpeech;
  const el = () => f.nativeElement as HTMLElement;
  const rows = () => [...el().querySelectorAll('li a')].map((a) =>
    `${a.querySelector('.title')?.textContent} ${a.querySelector('.state')?.textContent}`);
  const button = (text: string) => [...el().querySelectorAll('button')].find((b) => b.textContent?.trim() === text);
  const show = (skills: ReturnType<typeof mastery>[], extra: Record<string, unknown> = {}) => {
    f.componentRef.setInput('catalog', { grade: 2, skills: skills.map((s) => skill(s.skillCode)) });
    f.componentRef.setInput('mastery', { skills });
    for (const [k, v] of Object.entries(extra)) f.componentRef.setInput(k, v);
    f.detectChanges();
  };

  beforeEach(() => {
    speech = new FakeSpeech();
    TestBed.configureTestingModule({
      imports: [ReviewList],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([]),
        { provide: SpeechService, useValue: speech }],
    });
    f = TestBed.createComponent(ReviewList);
  });
  afterEach(() => {
    delete document.documentElement.dataset['band'];
  });

  it('leaves out a skill that cannot be practised on its own (#179)', () => {
    show([{ ...mastery('A', 'DUE', '2026-12-05T05:00:00Z'), playable: false } as ReturnType<typeof mastery>, mastery('B', 'DUE', '2026-12-05T05:00:00Z')]);
    expect(rows()).toHaveLength(1);
    expect(rows()[0]).toContain('Title B');
  });

  it('lists Due, Rusty and Relearning (as Rusty) by nextReviewAt, each starting its skill', () => {
    show([
      mastery('A', 'RUSTY', '2026-12-05T05:00:00.500Z'),
      mastery('B', 'LEARNING', '2026-12-01T05:00:00Z'),
      mastery('C', 'RELEARNING', '2026-12-05T05:00:00Z'), // no fraction: earlier than A, but not as text
      mastery('D', 'DUE', '2026-12-02T05:00:00Z'),
      mastery('E', 'MASTERED', '2026-12-30T05:00:00Z'),
      mastery('F', 'NEW'),
    ]);
    expect(rows()).toEqual(['Title D Due', 'Title C Rusty', 'Title A Rusty']);
    expect([...el().querySelectorAll('li a')].map((a) => a.getAttribute('href')))
      .toEqual(['/play/skill/D', '/play/skill/C', '/play/skill/A']);
  });

  it("keeps the API's order for rows without a date, after dated ones", () => {
    show([mastery('A', 'DUE'), mastery('B', 'DUE'), mastery('C', 'DUE', '2026-12-02T05:00:00Z')]);
    expect(rows()).toEqual(['Title C Due', 'Title A Due', 'Title B Due']);
  });

  it('renders nothing when there is nothing to review', () => {
    show([mastery('A', 'LEARNING', '2026-12-02T05:00:00Z')]);
    expect(el().textContent?.trim()).toBe('');
    f.componentRef.setInput('mastery', null);
    f.detectChanges();
    expect(el().textContent?.trim()).toBe('');
  });

  it('gives no row to a skill the catalog does not list', () => {
    show([mastery('A', 'DUE', '2026-12-02T05:00:00Z')], { catalog: { grade: 2, skills: [] } });
    expect(el().textContent?.trim()).toBe('');
  });

  it('shows five rows and a button that names the full count', () => {
    show(['A', 'B', 'C', 'D', 'E', 'F', 'G'].map((c, i) => mastery(c, 'DUE', `2026-12-0${i + 1}T05:00:00Z`)));
    expect(rows()).toHaveLength(5);
    button('Show all 7')!.click();
    f.detectChanges();
    expect(rows()).toHaveLength(7);
    expect(button('Show fewer')!.getAttribute('aria-expanded')).toBe('true');
    button('Show fewer')!.click();
    f.detectChanges();
    expect(rows()).toHaveLength(5);
  });

  it('shows no button for five rows', () => {
    show(['A', 'B', 'C', 'D', 'E'].map((c) => mastery(c, 'DUE')));
    expect(rows()).toHaveLength(5);
    expect(el().querySelector('.more')).toBeNull();
  });

  it('shows the Power-up after the skills, and on its own when no skill is due', () => {
    const powerUp = { id: 'a', status: 'CHECKING', message: 'A quick check is ready.', progress: 10 };
    show([mastery('A', 'DUE')], { powerUp });
    const power = el().querySelector('.power')!;
    expect(power.textContent).toContain('A quick check is ready.');
    expect(power.querySelector('[role="progressbar"]')?.getAttribute('aria-valuenow')).toBe('10');
    expect(!!(el().querySelector('ul')!.compareDocumentPosition(power) & Node.DOCUMENT_POSITION_FOLLOWING)).toBe(true);
    show([]);
    expect(el().textContent).toContain('To review');
    expect(el().querySelector('.power')).not.toBeNull();
    expect(el().querySelector('ul')).toBeNull();
  });

  it('reads a row title aloud for Junior only', () => {
    TestBed.inject(GradeBandService).set('junior');
    show([mastery('A', 'DUE')]);
    const read = el().querySelector<HTMLButtonElement>('button[aria-label="Read Title A aloud"]')!;
    read.click();
    expect(speech.spoken).toEqual(['Title A']);
    speech.available.set(false);
    f.detectChanges();
    expect(read.disabled).toBe(true);
    TestBed.inject(GradeBandService).set('explorer');
    f.detectChanges();
    expect(el().querySelector('button')).toBeNull();
    expect(rows()).toEqual(['Title A Due']);
  });
});
