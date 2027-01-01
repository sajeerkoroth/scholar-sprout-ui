import { RewardValue } from '../../core/api/reward.service';

const SYMBOL: Record<string, string> = { INR: '₹', USD: '$' };

/** e.g. "6 QR", "₹120", "$3.50"; whole amounts have no decimals. */
export function money(amount: number, currency: string) {
  const n = Number.isInteger(amount) ? String(amount) : amount.toFixed(2);
  return SYMBOL[currency] ? `${SYMBOL[currency]}${n}` : `${n} ${currency === 'QAR' ? 'QR' : currency}`;
}

/** What a finished week gives, e.g. "6 QR" or the gift's name; null for a gift that was not earned. */
export function rewardLabel(r: RewardValue): string | null {
  if (r.kind === 'MONEY') return money(r.amount ?? 0, r.currency ?? '');
  return r.kind === 'GIFT' && r.giftEarned ? (r.giftName ?? null) : null;
}

/** e.g. "13–19 Dec" or "27 Dec – 2 Jan"; dates have no time zone, so they are read and written in UTC. */
export function weekLabel(start: string, end: string) {
  const f = (d: string, o: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', ...o }).format(new Date(`${d}T00:00:00Z`));
  const last = f(end, { day: 'numeric', month: 'short' });
  return start.slice(0, 7) === end.slice(0, 7) ? `${f(start, { day: 'numeric' })}–${last}` : `${f(start, { day: 'numeric', month: 'short' })} – ${last}`;
}

/** e.g. "Tuesday". */
export function dayName(date: string) {
  return new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', weekday: 'long' }).format(new Date(`${date}T00:00:00Z`));
}
