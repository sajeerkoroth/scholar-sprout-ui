import { MissionPicture, MissionStep } from '../../core/api/mission.service';

/** Text as it should be heard: a voice may read "5/10" as a date, and signs not at all. */
export function spoken(text: string) {
  return text
    .replace(/(\d) (\d+\/\d+)/g, '$1 and $2')
    .replace(/(\d+)\/(\d+)/g, '$1 over $2')
    .replace(/ = /g, ' equals ')
    .replace(/ \+ /g, ' plus ')
    .replace(/(\d) × (?=\d)/g, '$1 times ')
    .replace(/(\d) [−-] (?=\d)/g, '$1 minus ');
}

/**
 * How large to draw a measured or filled thing, 0–1. Things measured in the same unit in one mission share a scale, so
 * a 6-hand bed looks longer than a 4-hand mat; one table measured in big and in small hands keeps its size.
 */
export function thingScale(step: MissionStep, steps: MissionStep[]) {
  const size = (s: MissionStep) => (s.kind === 'measure' ? s.length : s.kind === 'pour' ? s.holds : 0);
  const unit = (s: MissionStep) => (s.kind === 'measure' || s.kind === 'pour' ? s.unitName : null);
  const same = steps.filter((s) => s.kind === step.kind && unit(s) === unit(step));
  return size(step) / Math.max(size(step), ...same.map(size));
}

/** What an activity makes the robot say, with the pictures shown for it: their captions are heard, not written twice. */
export interface Said {
  say: string;
  pics?: MissionPicture[];
}

/** The child's own guess in this lesson (docs#183). */
export interface Guess {
  id: string;
  text: string;
}

/** Captions to be heard after the robot's words. */
export function captionsOf(pics: MissionPicture[] = []) {
  return pics.flatMap((p) => (p.type === 'image' && p.caption ? [p.caption] : [])).join(' ');
}

/** What is on screen when a step opens, for a child who cannot read it: captions, the first thing to sort, the card for home,
 *  and cards with words only, in the order shown (`mix`), unless reading them is the task (docs#210). */
export function alsoOnScreen(step: MissionStep | undefined, mix: number[] = []): string {
  if (step && 'readCards' in step && step.readCards === false) return '';
  switch (step?.kind) {
    case 'story':
    case 'choose': return captionsOf(step.pics);
    case 'recap': return [captionsOf(step.pics), ...(step.home ? ['Try it at home.', ...step.home.todo] : [])].join(' ').trim();
    case 'shade': return captionsOf(step.match ? [step.match] : []);
    case 'watch': return captionsOf([step.frames[0]]);
    case 'try': return captionsOf(step.start ? [step.start] : []);
    case 'why': return captionsOf([step.frames[0].pic]);
    case 'sort': return ended(step.things[0].text);
    case 'order': return step.items.some((it) => it.icon || it.pic) ? '' : mix.map((i) => ended(step.items[i].text)).join(' ');
    case 'build': return mix.map((i) => ended(step.cards[i])).join(' ');
    case 'spot': return step.sentences.map((s) => unmarked(s.text)).join(' ');
    case 'change': return step.words.map((w) => ended(w.from)).join(' ');
    default: return '';
  }
}

/** With a full stop, so that a voice pauses after it; a sentence keeps its own. */
export function ended(text: string) {
  return /[.?!]["'”’]?$/.test(text) ? text : `${text}.`;
}

/** Without the square brackets that mark words or letters in a lesson (docs#210). */
export function unmarked(text: string) {
  return text.replace(/[[\]]/g, '');
}

type BuildStep = Extract<MissionStep, { kind: 'build' }>;

/** Every order of the cards that makes a right sentence. */
export function rightOrders(step: BuildStep) {
  return [step.cards, ...(step.also ?? [])];
}

/** The order in which a step shows its cards, by their place in the step; empty for a step that does not mix them. */
export function cardMix(step: MissionStep): number[] {
  if (step.kind === 'order') return mixed(range(step.items.length));
  if (step.kind !== 'build') return [];
  const isRight = (mix: number[]) => rightOrders(step).some((order) => order.every((w, i) => w === step.cards[mix[i]]));
  let mix = mixed(range(step.cards.length));
  // Two cards with the same word, or a second right order, can make a mix right. The limit is for cards with no wrong order.
  for (let tries = 0; tries < 50 && isRight(mix); tries++) mix = mixed(range(step.cards.length));
  return mix;
}

/** The items mixed up, never already in the right order. */
export function mixed<T>(items: T[]): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out.length > 1 && out.every((x, i) => x === items[i]) ? [...out.slice(1), out[0]] : out;
}

export function range(n: number) {
  return Array.from({ length: n }, (_, i) => i);
}
