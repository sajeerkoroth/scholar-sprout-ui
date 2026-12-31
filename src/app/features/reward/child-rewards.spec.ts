import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { OidcSecurityService } from 'angular-auth-oidc-client';
import { of } from 'rxjs';
import { ChildRewards, RewardWeek } from '../../core/api/reward.service';
import { ChildRewardsPage } from './child-rewards';
import { money, weekLabel } from './reward-text';

/** Synthetic data only. */
const URL = '/api/v1/children/kid-1/rewards';
const WEEK: RewardWeek = {
  weekStart: '2026-12-13', weekEnd: '2026-12-19', status: 'WAITING', points: 640, weeklyCap: 1000,
  proof: { status: 'DONE', factor: 0.8, questions: 15, right: 10, proofPercent: 67, practicePercent: 84 }, payablePoints: 512,
  workedOut: { kind: 'MONEY', amount: 5, currency: 'QAR', weeklyBudget: 10 },
};
const REWARDS: ChildRewards = {
  setting: { fromWeek: '2026-12-13', kind: 'MONEY', currency: 'QAR', weeklyBudget: 10 }, weeks: [WEEK],
  currencies: [{ code: 'QAR', step: 1 }, { code: 'INR', step: 10 }], signInAgain: false,
};

describe('Rewards for a parent (#159)', () => {
  let http: HttpTestingController;
  let f: ComponentFixture<ChildRewardsPage>;
  let go: string[];
  let signIns: unknown[];
  const el = () => f.nativeElement as HTMLElement;
  const button = (text: string) => [...el().querySelectorAll('button')].find((b) => b.textContent!.trim() === text);
  const tap = (text: string) => { button(text)!.click(); f.detectChanges(); };

  beforeEach(() => {
    signIns = [];
    sessionStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([]),
        { provide: OidcSecurityService, useValue: { isAuthenticated$: of({ isAuthenticated: true }),
          authorize: (_: unknown, options: unknown) => signIns.push(options) } },
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ childId: 'kid-1' }) } } }],
    });
    http = TestBed.inject(HttpTestingController);
    go = [];
    TestBed.inject(Router).navigateByUrl = (url) => { go.push(String(url)); return Promise.resolve(true); };
  });
  afterEach(() => http.verify());

  const open = (rewards: ChildRewards = REWARDS) => {
    f = TestBed.createComponent(ChildRewardsPage);
    f.detectChanges();
    http.expectOne('/api/v1/children').flush([{ id: 'kid-1', grade: 5 }]);
    http.expectOne(URL).flush(rewards);
    f.detectChanges();
  };

  it('shows how a week was worked out, and approves it with the parent\'s own amount', () => {
    open();
    expect(el().textContent).toMatch(/13–19 Dec.*Waiting for you.*640.*10 of 15 right \(67%, practice 84%\).*512.*5 QR/s);
    const amount = el().querySelector<HTMLInputElement>('input[type=number]')!;
    amount.value = '12';
    tap('Approve');
    expect(el().querySelector('[role=alert]')!.textContent).toContain('from 0 to 10 QR');
    amount.value = '6';
    tap('Approve');
    const call = http.expectOne({ method: 'PUT', url: `${URL}/weeks/2026-12-13` });
    expect(call.request.body).toEqual({ status: 'APPROVED', amount: 6 });
    call.flush({ ...WEEK, status: 'APPROVED', approved: { ...WEEK.workedOut, amount: 6 } });
    f.detectChanges();
    expect(el().querySelector('[role=alert]')).toBeNull();
    tap('Mark as given');
    const given = http.expectOne(`${URL}/weeks/2026-12-13`);
    expect(given.request.body).toEqual({ status: 'GIVEN' });
    given.flush({ ...WEEK, status: 'GIVEN', approved: { ...WEEK.workedOut, amount: 6 } });
    f.detectChanges();
    expect(el().textContent).toContain('✓ Given');
    expect(button('Mark as given')).toBeUndefined();
  });

  it('has nothing to hand over when the parent approved no gift', () => {
    const none = { kind: 'GIFT' as const, giftName: 'A trip to the pool', giftPoints: 600, giftEarned: false };
    open({ ...REWARDS, weeks: [{ ...WEEK, status: 'APPROVED', workedOut: none, approved: none }] });
    expect(el().textContent).toContain('No gift');
    expect(button('Mark as given')).toBeUndefined();
    expect(button('Hold for now')).toBeDefined();
  });

  it('offers no decision while the child can still take the Proof Round', () => {
    open({ ...REWARDS, weeks: [{ ...WEEK, status: 'PROOF_OPEN', proof: { status: 'OPEN', factor: 1 } }] });
    expect(el().textContent).toContain('Your child can take it now');
    expect(button('Approve')).toBeUndefined();
  });

  it('asks for the password when the sign-in is old, and comes back to this page', () => {
    open({ ...REWARDS, signInAgain: true });
    expect(button('Approve')).toBeUndefined();
    expect(button('Save')).toBeUndefined();
    tap('Sign in again');
    expect(signIns).toEqual([{ customParams: { prompt: 'login' } }]);
    expect(sessionStorage.getItem('ss-return')).toContain('"url"');
  });

  it('asks for it too when the sign-in grew old on the page', () => {
    open();
    tap('Hold for now');
    http.expectOne(`${URL}/weeks/2026-12-13`).flush(null, { status: 401, statusText: 'Unauthorized' });
    f.detectChanges();
    expect(button('Sign in again')).toBeDefined();
    expect(go).toEqual([]);
  });

  it('starts on 10 QAR and saves money or a gift', () => {
    open({ ...REWARDS, setting: undefined, weeks: [] });
    expect(el().textContent).toContain('No reward yet.');
    tap('Save');
    const first = http.expectOne({ method: 'PUT', url: `${URL}/setting` });
    expect(first.request.body).toEqual({ kind: 'MONEY', currency: 'QAR', weeklyBudget: 10 });
    first.flush(REWARDS);
    f.detectChanges();
    expect(el().textContent).toContain('✓ Saved');
    expect(el().textContent).toContain('Now: 10 QR for a full week');
    el().querySelector<HTMLInputElement>('input[value=GIFT]')!.click();
    f.detectChanges();
    const gift = el().querySelector<HTMLInputElement>('input[name=gift]')!;
    gift.value = ' Pool trip ';
    gift.dispatchEvent(new Event('input'));
    f.detectChanges();
    tap('Save');
    const second = http.expectOne(`${URL}/setting`);
    expect(second.request.body).toEqual({ kind: 'GIFT', giftName: 'Pool trip', giftPoints: 1000 });
    second.flush({ ...REWARDS, nextSetting: { fromWeek: '2026-12-20', kind: 'GIFT', giftName: 'Pool trip', giftPoints: 1000 } });
    f.detectChanges();
    expect(el().textContent).toContain('From next week: Pool trip for 1000 points in a week');
  });

  it('sends anyone else Home', () => {
    f = TestBed.createComponent(ChildRewardsPage);
    f.detectChanges();
    http.expectOne(URL);
    http.expectOne('/api/v1/children').flush(null, { status: 403, statusText: 'Forbidden' });
    expect(go).toEqual(['/']);
  });

  it('writes amounts and weeks plainly', () => {
    expect([money(6, 'QAR'), money(120, 'INR'), money(3.5, 'USD'), money(4, 'EUR')]).toEqual(['6 QR', '₹120', '$3.50', '4 EUR']);
    expect(weekLabel('2026-12-27', '2027-01-02')).toBe('27 Dec – 2 Jan');
  });
});
