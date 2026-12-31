import { MissionStep } from '../../core/api/mission.service';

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

/** The captions of the pictures on screen, to be heard after the robot's words: the step's own, or those of the reply just given. */
export function captionsOf(step: MissionStep | undefined, says: string) {
  if (!step) return '';
  const option = 'options' in step ? step.options.find((o) => o.reply === says) : undefined;
  const pics = option?.pics ?? ('pics' in step ? step.pics : 'match' in step && step.match ? [step.match] : undefined) ?? [];
  return pics.flatMap((p) => (p.type === 'image' && p.caption ? [p.caption] : [])).join(' ');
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
