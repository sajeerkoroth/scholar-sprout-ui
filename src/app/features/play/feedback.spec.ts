import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { SpeechService } from '../../core/speech/speech.service';
import { Feedback } from './feedback';

describe('Feedback (S8)', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('celebrates a correct answer with the server points, then moves on by itself', async () => {
    await TestBed.configureTestingModule({
      imports: [Feedback],
      providers: [{ provide: SpeechService, useValue: { available: signal(true), speak: () => {} } }],
    }).compileComponents();
    const f = TestBed.createComponent(Feedback);
    let moved = 0;
    f.componentInstance.next.subscribe(() => moved++);
    f.componentRef.setInput('itemType', 'MCQ');
    f.componentRef.setInput('result', {
      attemptId: 'x', slot: 0, correct: true, hintUsed: true, pointsAwarded: 1,
      feedback: { hint: 'h', explanation: 'e' },
    });
    f.detectChanges();
    expect(f.nativeElement.textContent).toContain('+1 point');
    expect(f.nativeElement.textContent).not.toContain('points');
    vi.advanceTimersByTime(2000);
    expect(moved).toBe(1);
  });

  it('shows no points line when the server awarded none', async () => {
    await TestBed.configureTestingModule({
      imports: [Feedback],
      providers: [{ provide: SpeechService, useValue: { available: signal(true), speak: () => {} } }],
    }).compileComponents();
    const f = TestBed.createComponent(Feedback);
    f.componentRef.setInput('itemType', 'NUMBER');
    f.componentRef.setInput('result', {
      attemptId: 'x', slot: 0, correct: true, hintUsed: false, pointsAwarded: 0,
      feedback: { hint: 'h', explanation: 'e' },
    });
    f.detectChanges();
    expect(f.nativeElement.textContent).not.toContain('+0');
  });
});
