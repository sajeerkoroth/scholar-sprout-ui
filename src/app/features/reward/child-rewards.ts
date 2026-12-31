import { ChangeDetectionStrategy, Component, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { forkJoin, Observable } from 'rxjs';
import { ChildSummary, FamilyService } from '../../core/api/family.service';
import { ChildRewards, RewardDecision, RewardService, RewardSettingInput, RewardWeek } from '../../core/api/reward.service';
import { SignInAgainService } from '../../core/auth/sign-in-again.service';
import { childLabel, failText } from '../exam/exam-text';
import { money, rewardLabel, weekLabel } from './reward-text';

type Kind = RewardSettingInput['kind'];

const KINDS: { kind: Kind; name: string; about: string }[] = [
  { kind: 'MONEY', name: 'Money', about: 'A full week pays the whole amount, a smaller week its share' },
  { kind: 'GIFT', name: 'A gift', about: 'Earned when a week reaches the points you choose' },
  { kind: 'NONE', name: 'No reward', about: 'Points only' },
];

/**
 * A parent sets what a week can earn, sees the weeks, and approves, holds or marks them as given (docs#159). Every change
 * needs a recent sign-in, so a child holding the parent's phone cannot make one; the server decides that, and the page
 * asks for the password when it says so.
 */
@Component({
  selector: 'app-child-rewards',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink],
  template: `
    <main class="card">
      <a class="back" routerLink="/">‹ Home</a>
      @if (rewards(); as r) {
        <h1>Rewards</h1>
        <p class="muted">{{ childLabel(child()!.grade) }}. The app keeps the record. You give the money or the gift yourself.</p>

        @if (r.signInAgain) {
          <section class="box lock" aria-labelledby="lock-title">
            <h2 id="lock-title">Sign in again to make changes</h2>
            <p>This keeps rewards safe when your child uses this phone.</p>
            <button type="button" (click)="signIn.go()">Sign in again</button>
          </section>
        }
        @if (error(); as error) {
          <p class="error" role="alert">{{ error }}</p>
        }

        @for (w of r.weeks; track w.weekStart) {
          <section class="box" [attr.aria-labelledby]="'week-' + w.weekStart">
            <div class="head">
              <h2 [id]="'week-' + w.weekStart">{{ w.status === 'CURRENT' ? 'This week' : weekLabel(w.weekStart, w.weekEnd) }}</h2>
              <span class="status">{{ statusText[w.status] }}</span>
            </div>
            <dl>
              <div><dt>Points</dt><dd>{{ w.points }}{{ w.points > w.weeklyCap ? ' (' + w.weeklyCap + ' count)' : '' }}</dd></div>
              <div><dt>Proof Round</dt><dd>{{ proofText(w) }}</dd></div>
              @if (w.proof.factor < 1) {
                <div><dt>Points that count</dt><dd>{{ w.payablePoints }}</dd></div>
              }
              <div><dt>{{ w.status === 'CURRENT' ? 'Worth so far' : 'Worked out' }}</dt>
                <dd>{{ label(w.workedOut) ?? 'Gift not earned' + (w.status === 'CURRENT' ? ' yet' : '') }}</dd></div>
              @if (w.approved; as a) {
                <div><dt>Approved</dt><dd><strong>{{ label(a) ?? 'No gift' }}</strong></dd></div>
              }
            </dl>
            @if (!r.signInAgain) {
              @if (w.status === 'WAITING' || w.status === 'HELD') {
                @if (w.workedOut.kind === 'MONEY') {
                  <label class="field">Amount to give ({{ w.workedOut.currency }})
                    <input #amount type="number" inputmode="decimal" min="0" [max]="w.workedOut.weeklyBudget!" step="0.01"
                           [value]="w.workedOut.amount" [disabled]="busy()" />
                  </label>
                  <button type="button" [disabled]="busy()" (click)="approveMoney(w, amount.value)">Approve</button>
                } @else {
                  <div class="pick gift"><label>
                    <input #give type="checkbox" [checked]="w.workedOut.giftEarned" [disabled]="busy()" />
                    <span>Give {{ w.workedOut.giftName }}</span>
                  </label></div>
                  <button type="button" [disabled]="busy()" (click)="decide(w, { status: 'APPROVED', giftApproved: give.checked })">Approve</button>
                }
                @if (w.status === 'WAITING') {
                  <button type="button" class="plain-button" [disabled]="busy()" (click)="decide(w, { status: 'HELD' })">Hold for now</button>
                }
              } @else if (w.status === 'APPROVED') {
                @if (w.approved?.amount || w.approved?.giftEarned) {
                  <button type="button" [disabled]="busy()" (click)="decide(w, { status: 'GIVEN' })">Mark as given</button>
                }
                <button type="button" class="plain-button" [disabled]="busy()" (click)="decide(w, { status: 'HELD' })">Hold for now</button>
              }
            }
          </section>
        }

        <section class="box" aria-labelledby="set-title">
          <h2 id="set-title">What a week can earn</h2>
          <p>{{ r.setting ? 'Now: ' + settingText(r.setting) : 'No reward yet.' }}</p>
          @if (r.nextSetting; as n) {
            <p>From next week: {{ settingText(n) }}</p>
          }
          @if (!r.signInAgain) {
            <form (submit)="save($event)">
              <fieldset [disabled]="busy()">
                <legend>{{ r.setting ? 'Change it from next week' : 'Start this week' }}</legend>
                <ul class="plain">
                  @for (k of kinds; track k.kind) {
                    <li class="pick">
                      <label>
                        <input type="radio" name="kind" [value]="k.kind" [checked]="kind() === k.kind" (change)="kind.set(k.kind)" />
                        <span>{{ k.name }}<br /><span class="muted small">{{ k.about }}</span></span>
                      </label>
                    </li>
                  }
                </ul>
              </fieldset>
              @if (kind() === 'MONEY') {
                <label class="field">Currency
                  <select name="currency" [disabled]="busy()" (change)="currency.set($any($event.target).value)">
                    @for (c of r.currencies; track c.code) {
                      <option [value]="c.code" [selected]="c.code === currency()">{{ c.code }}</option>
                    }
                  </select>
                </label>
                <label class="field">A full week pays
                  <input name="budget" type="number" inputmode="decimal" [min]="step()" [step]="step()" required [disabled]="busy()"
                         [value]="budget()" (input)="budget.set($any($event.target).value)" />
                </label>
              } @else if (kind() === 'GIFT') {
                <label class="field">Gift
                  <input name="gift" type="text" maxlength="60" required placeholder="A trip to the pool" [disabled]="busy()"
                         [value]="gift()" (input)="gift.set($any($event.target).value)" />
                </label>
                <label class="field">Points needed in one week (100 to 1000)
                  <input name="points" type="number" inputmode="numeric" min="100" max="1000" required [disabled]="busy()"
                         [value]="giftPoints()" (input)="giftPoints.set($any($event.target).value)" />
                </label>
              }
              <p role="status">{{ saved() ? '✓ Saved' : '' }}</p>
              <button type="submit" [disabled]="busy()">Save</button>
            </form>
          }
        </section>
      } @else if (error()) {
        <p class="error" role="alert">{{ error() }}</p>
        <button type="button" (click)="load()">Try again</button>
      } @else {
        <p class="muted" role="status">Loading…</p>
      }
    </main>
  `,
  styleUrl: '../exam/parent.scss',
  styles: `
    .box { box-sizing: border-box; margin-bottom: 1rem; padding: 1rem; border: 2px solid var(--ss-line); border-radius: var(--ss-radius-lg); background: #fff; }
    .lock { background: var(--ss-sun-soft); }
    .status { padding: 0.15rem 0.75rem; border-radius: var(--ss-radius-full); background: var(--ss-grey-soft); font-weight: 700; font-size: 0.9rem; }
    dl { margin: 0.75rem 0; display: grid; gap: 0.35rem; }
    dl div { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 0 1rem; }
    dt { color: var(--ss-slate); }
    dd { margin: 0; text-align: end; }
    .box > button, form > button { width: 100%; }
    .box > button + button { margin-top: 0.5rem; }
    .plain-button { background: #fff; color: var(--ss-blue); border-color: var(--ss-line-strong); }
    .gift { margin-bottom: 1rem; }
  `,
})
export class ChildRewardsPage implements OnInit {
  private readonly api = inject(RewardService);
  private readonly family = inject(FamilyService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly signIn = inject(SignInAgainService);

  protected readonly childId = inject(ActivatedRoute).snapshot.paramMap.get('childId')!;
  protected readonly childLabel = childLabel;
  protected readonly weekLabel = weekLabel;
  protected readonly label = rewardLabel;
  protected readonly kinds = KINDS;
  protected readonly statusText: Record<RewardWeek['status'], string> = {
    CURRENT: 'Running', PROOF_OPEN: 'Proof Round open', WAITING: 'Waiting for you', HELD: 'On hold', APPROVED: 'Approved', GIVEN: '✓ Given',
  };

  protected readonly child = signal<ChildSummary | null>(null);
  protected readonly rewards = signal<ChildRewards | null>(null);
  protected readonly busy = signal(false);
  protected readonly saved = signal(false);
  protected readonly error = signal<string | null>(null);

  /** The form; it opens on the setting that will be in force next, or on the family's usual 10 QAR. */
  protected readonly kind = signal<Kind>('MONEY');
  protected readonly currency = signal('QAR');
  protected readonly budget = signal('10');
  protected readonly gift = signal('');
  protected readonly giftPoints = signal('1000');

  ngOnInit() {
    this.load();
  }

  protected load() {
    this.error.set(null);
    forkJoin({ kids: this.family.listMyChildren(), rewards: this.api.ofChild(this.childId) })
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: ({ kids, rewards }) => {
          const kid = kids.find((k) => k.id === this.childId);
          if (!kid) {
            this.router.navigateByUrl('/');
            return;
          }
          this.child.set(kid);
          this.rewards.set(rewards);
          const s = rewards.nextSetting ?? rewards.setting;
          if (!s) return;
          this.kind.set(s.kind);
          if (s.currency) this.currency.set(s.currency);
          if (s.weeklyBudget) this.budget.set(String(s.weeklyBudget));
          if (s.giftName) this.gift.set(s.giftName);
          if (s.giftPoints) this.giftPoints.set(String(s.giftPoints));
        },
        error: (e) => this.fail(e.status),
      });
  }

  protected step() {
    return this.rewards()?.currencies.find((c) => c.code === this.currency())?.step ?? 1;
  }

  protected settingText(s: NonNullable<ChildRewards['setting']>) {
    return s.kind === 'MONEY' ? `${money(s.weeklyBudget!, s.currency!)} for a full week`
      : s.kind === 'GIFT' ? `${s.giftName} for ${s.giftPoints} points in a week` : 'no reward';
  }

  protected proofText({ proof: p }: RewardWeek) {
    switch (p.status) {
      case 'NOT_YET': return 'After the week ends';
      case 'NOT_NEEDED': return 'Not needed';
      case 'OPEN': return 'Your child can take it now';
      default:
        return p.questions ? `${p.right} of ${p.questions} right (${p.proofPercent}%${p.practicePercent != null ? `, practice ${p.practicePercent}%` : ''})`
          : 'Not taken';
    }
  }

  protected approveMoney(week: RewardWeek, amount: string) {
    const value = Number(amount);
    const most = week.workedOut.weeklyBudget!;
    if (amount.trim() === '' || !(value >= 0 && value <= most)) {
      this.error.set(`Enter an amount from 0 to ${money(most, week.workedOut.currency!)}.`);
      return;
    }
    this.decide(week, { status: 'APPROVED', amount: value });
  }

  protected decide(week: RewardWeek, decision: RewardDecision) {
    this.change(this.api.decide(this.childId, week.weekStart, decision), (w) =>
      this.rewards.update((r) => r && { ...r, weeks: r.weeks.map((x) => (x.weekStart === w.weekStart ? w : x)) }));
  }

  protected save(event: Event) {
    event.preventDefault();
    const kind = this.kind();
    const body: RewardSettingInput = kind === 'MONEY' ? { kind, currency: this.currency(), weeklyBudget: Number(this.budget()) }
      : kind === 'GIFT' ? { kind, giftName: this.gift().trim(), giftPoints: Number(this.giftPoints()) } : { kind };
    this.change(this.api.set(this.childId, body), (r) => {
      this.rewards.set(r);
      this.saved.set(true);
    });
  }

  private change<T>(call: Observable<T>, done: (value: T) => void) {
    if (this.busy()) return;
    this.busy.set(true);
    this.saved.set(false);
    this.error.set(null);
    call.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (v) => {
        this.busy.set(false);
        done(v);
      },
      error: (e) => {
        this.busy.set(false);
        // The sign-in grew old while the page was open: ask again, and keep what is on screen.
        if (e.status === 401) this.rewards.update((r) => r && { ...r, signInAgain: true });
        else if (e.status === 400) this.error.set('Check what you entered, then try again.');
        else if (e.status === 409) this.error.set('This week has changed. Open this page again.');
        else this.fail(e.status);
      },
    });
  }

  private fail(status: number) {
    if ([401, 403, 404].includes(status)) this.router.navigateByUrl('/');
    else this.error.set(failText(status));
  }
}
