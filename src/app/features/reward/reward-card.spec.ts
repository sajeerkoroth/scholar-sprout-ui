import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { MyReward } from '../../core/api/reward.service';
import { RewardCard } from './reward-card';

/** Synthetic data only. */
describe('Reward card on the child\'s Home (#159, #160)', () => {
  let http: HttpTestingController;
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])] });
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  const render = (body: MyReward | null) => {
    const f = TestBed.createComponent(RewardCard);
    f.detectChanges();
    http.expectOne('/api/v1/me/reward').flush(body, body ? {} : { status: 500, statusText: 'Error' });
    f.detectChanges();
    return f.nativeElement as HTMLElement;
  };
  const proof = { weekStart: '2026-12-13', lastDay: '2026-12-22', questions: 15, answered: 0, secondsPerQuestion: 90 };
  const week = { weekStart: '2026-12-13', points: 640, payablePoints: 640 };

  it('says the rules of a waiting Proof Round before Start', () => {
    const el = render({ proof });
    expect(el.textContent).toMatch(/15 questions .*no hints.*90 seconds.*Finish by Tuesday/s);
    expect(el.querySelector('a.start')!.getAttribute('href')).toBe('/play/proof');
    expect(el.querySelector('a.start')!.textContent).toBe('Start');
    const begun = render({ proof: { ...proof, answered: 4 } });
    expect(begun.textContent).toContain('11 questions left');
    expect(begun.querySelector('a.start')!.textContent).toBe('Keep going');
  });

  it('names the reward only once the parent has approved it', () => {
    expect(render({ lastWeek: { ...week, status: 'CHECKING', payablePoints: 400 } }).textContent)
      .toMatch(/400 of your 640 points count.*Your parent is checking/s);
    const reward = { kind: 'MONEY' as const, amount: 6, currency: 'QAR' };
    expect(render({ lastWeek: { ...week, status: 'APPROVED', reward } }).textContent).toContain('You will get: 6 QR');
    expect(render({ lastWeek: { ...week, status: 'GIVEN', reward } }).textContent).toContain('You got: 6 QR');
    expect(render({ lastWeek: { ...week, status: 'APPROVED', reward: { kind: 'GIFT', giftName: 'Pool trip', giftEarned: false } } })
      .textContent).toContain('No gift last week');
  });

  it('is not there when there is nothing to say or it cannot be read', () => {
    expect(render({}).textContent).toBe('');
    expect(render(null).textContent).toBe('');
  });
});
