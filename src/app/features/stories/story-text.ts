import { PassageEvidence, PassagePage, PassageWord } from '../../core/api/passage.service';

/** A piece of a sentence; with `word` the child can tap it for the meaning. */
export interface Piece { text: string; word?: PassageWord }
export interface Sentence { pieces: Piece[]; marked: boolean }

const escaped = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Cuts a sentence at the explained words. Each is offered once a page, where it stands first; `offered` remembers which. */
function pieces(text: string, words: PassageWord[], offered: Set<string>): Piece[] {
  const open = words.filter((w) => !offered.has(w.word));
  if (!open.length) return [{ text }];
  const out: Piece[] = [];
  let rest = 0;
  for (const m of text.matchAll(new RegExp(`(?<![\\p{L}\\p{N}])(?:${open.map((w) => escaped(w.word)).join('|')})(?![\\p{L}\\p{N}])`, 'giu'))) {
    const word = open.find((w) => w.word.toLowerCase() === m[0].toLowerCase());
    if (!word || offered.has(word.word)) continue;
    offered.add(word.word);
    if (m.index > rest) out.push({ text: text.slice(rest, m.index) });
    out.push({ text: m[0], word });
    rest = m.index + m[0].length;
  }
  if (rest < text.length) out.push({ text: text.slice(rest) });
  return out;
}

/** The paragraphs of a page, with the explained words and the sentences to mark (counted from 1 through the page). */
export function paragraphs(page: PassagePage, words: PassageWord[] = [], marked: number[] = []): Sentence[][] {
  const offered = new Set<string>();
  let n = 0;
  return page.text.map((p) => p.map((s) => ({ pieces: pieces(s, words, offered), marked: marked.includes(++n) })));
}

/** Only the paragraphs with a sentence that proves the answer. */
export const proofOf = (page: PassagePage, evidence: PassageEvidence) =>
  paragraphs(page, [], evidence.sentences).filter((p) => p.some((s) => s.marked));

export const spokenPage = (page: PassagePage) => page.text.flat().join(' ');
