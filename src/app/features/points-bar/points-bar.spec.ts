import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Points } from '../../core/api/points.service';
import { GradeBandService } from '../../core/band/grade-band.service';
import { PointsBar } from './points-bar';

/** Synthetic totals only. */
const POINTS = '/api/v1/me/points';
const week = (thisWeek: number): Points => ({ today: 12, thisWeek, dailyCap: 200, weeklyCap: 1000 });

describe('PointsBar (S4)', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => {
    http.verify();
    delete document.documentElement.dataset['band'];
  });

  const render = (thisWeek: number) => {
    const f = TestBed.createComponent(PointsBar);
    f.detectChanges();
    http.expectOne(POINTS).flush(week(thisWeek));
    f.detectChanges();
    return f.nativeElement as HTMLElement;
  };

  it('shows Explorer this week out of the weekly target, as the server sent them', () => {
    TestBed.inject(GradeBandService).set('explorer');
    const el = render(330);
    const bar = el.querySelector('[role=progressbar]')!;
    expect(bar.getAttribute('aria-valuenow')).toBe('330');
    expect(bar.getAttribute('aria-valuemax')).toBe('1000');
    expect(bar.getAttribute('aria-label')).toBe('330 of 1000 points this week');
    expect(el.textContent).toContain('330 / 1000');
    expect((el.querySelector('.fill') as HTMLElement).style.inlineSize).toBe('33%');
    expect(el.querySelector('.stars')).toBeNull();
  });

  it('shows Junior a star bar: one star per tenth of the target, never more than ten', () => {
    TestBed.inject(GradeBandService).set('junior');
    let el = render(299);
    expect(el.querySelectorAll('.stars app-star')).toHaveLength(10);
    expect(el.querySelectorAll('.stars .on')).toHaveLength(2);
    expect(el.querySelector('.track')).toBeNull();
    el = render(1250);
    expect(el.querySelectorAll('.stars .on')).toHaveLength(10);
  });

  it('says what the points are worth so far, as the server worked it out (#159)', () => {
    const worth = (reward: Points['reward']) => {
      const f = TestBed.createComponent(PointsBar);
      f.detectChanges();
      http.expectOne(POINTS).flush({ ...week(640), reward });
      f.detectChanges();
      return (f.nativeElement as HTMLElement).querySelector('.worth')?.textContent?.trim();
    };
    expect(worth({ kind: 'MONEY', amount: 6, currency: 'QAR', weeklyBudget: 10 })).toBe('🎁 6 QR so far');
    expect(worth({ kind: 'GIFT', giftName: 'Pool trip', giftPoints: 800, giftEarned: false })).toBe('🎁 Pool trip at 800 points');
    expect(worth({ kind: 'GIFT', giftName: 'Pool trip', giftPoints: 600, giftEarned: true })).toBe('🎁 Pool trip: you reached it!');
    expect(worth(undefined)).toBeUndefined();
  });

  it('is one star and the number for both bands when compact (#146)', () => {
    TestBed.inject(GradeBandService).set('junior');
    const f = TestBed.createComponent(PointsBar);
    f.componentRef.setInput('compact', true);
    f.detectChanges();
    http.expectOne(POINTS).flush(week(47));
    f.detectChanges();
    const el = f.nativeElement as HTMLElement;
    expect(el.querySelector('.pill')?.getAttribute('aria-label')).toBe('47 points this week');
    expect(el.textContent?.trim()).toBe('47');
    expect(el.querySelectorAll('app-star')).toHaveLength(1);
  });

  it('shows nothing until the server answers, and keeps the last total if a later read fails', () => {
    const f = TestBed.createComponent(PointsBar);
    f.detectChanges();
    expect((f.nativeElement as HTMLElement).querySelector('[role=progressbar]')).toBeNull();
    http.expectOne(POINTS).flush(week(40));
    f.detectChanges();
    TestBed.createComponent(PointsBar).detectChanges();
    http.expectOne(POINTS).flush('down', { status: 503, statusText: 'Unavailable' });
    f.detectChanges();
    expect((f.nativeElement as HTMLElement).querySelector('[role=progressbar]')?.getAttribute('aria-valuenow')).toBe('40');
  });
});
