/** Published limits for each channel. */
export const CHANNEL_LIMITS = {
  linkedin: {post: 3000, hook: 210},
  x: {post: 280, url: 23},
  threads: {post: 500},
  newsletter: {subject: 60},
} as const;

/** Code points X weighs as one character; everything else, emoji included, weighs two. */
const LIGHT_RANGES: Array<[number, number]> = [
  [0x0000, 0x10ff],
  [0x2000, 0x200d],
  [0x2010, 0x201f],
  [0x2032, 0x2037],
];

const URL = /\b(?:https?:\/\/|www\.)[^\s<>"]+[^\s<>".,:;!?)\]'’”]/gi;
const PICTOGRAPHIC = /\p{Extended_Pictographic}/u;
const segmenter = new Intl.Segmenter(undefined, {granularity: 'grapheme'});

const isLight = (codePoint: number) => LIGHT_RANGES.some(([from, to]) => codePoint >= from && codePoint <= to);

/** Length as X counts it: URLs are 23, emoji and CJK characters are 2, most Latin text is 1. */
export function xLength(text: string): number {
  let total = 0;
  const rest = text.normalize('NFC').replace(URL, () => {
    total += CHANNEL_LIMITS.x.url;
    return '';
  });
  for (const {segment} of segmenter.segment(rest)) {
    if (PICTOGRAPHIC.test(segment) && segment !== '©' && segment !== '®' && segment !== '™') {
      total += 2;
      continue;
    }
    for (const char of segment) total += isLight(char.codePointAt(0)!) ? 1 : 2;
  }
  return total;
}

export const charLength = (text: string) => [...text].length;

export interface Part {
  start: number;
  end: number;
  text: string;
}

/** A thread written in one file, with its posts separated by lines of `---`. One part when there are none. */
export function threadParts(text: string): Part[] {
  const parts: Part[] = [];
  let cursor = 0;
  for (const match of text.matchAll(/^[ \t]*---[ \t]*$/gm)) {
    parts.push(trimPart(text, cursor, match.index ?? 0));
    cursor = (match.index ?? 0) + match[0].length;
  }
  parts.push(trimPart(text, cursor, text.length));
  return parts.filter((part) => part.text);
}

function trimPart(text: string, start: number, end: number): Part {
  const raw = text.slice(start, end);
  const lead = raw.length - raw.trimStart().length;
  const trimmed = raw.trim();
  return {start: start + lead, end: start + lead + trimmed.length, text: trimmed};
}

export interface SplitOptions {
  /** Defaults to 280, the X limit. */
  limit?: number;
  /** Add "1/5" to each post. Defaults to true. */
  numbering?: boolean;
  /** How to measure a post. Defaults to `xLength`. */
  measure?: (text: string) => number;
}

interface Piece {
  text: string;
  /** What joins this piece to the one before it in the same post. */
  joiner: string;
}

/**
 * Splits text into a thread. Breaks between paragraphs first, then sentences, then words, so posts end where a
 * thought ends. Lines of `---` force a break. Returns the text as one post when it already fits.
 */
export function splitThread(text: string, options: SplitOptions = {}): string[] {
  const limit = options.limit ?? CHANNEL_LIMITS.x.post;
  const measure = options.measure ?? xLength;
  const numbering = options.numbering ?? true;
  const forced = threadParts(text).map((part) => part.text);
  if (forced.length <= 1 && measure(text.trim()) <= limit) return text.trim() ? [text.trim()] : [];

  let digits = 1;
  for (;;) {
    const reserve = numbering ? 2 + digits * 2 + 1 : 0;
    const posts = forced.flatMap((part) => pack(part, limit - reserve, measure));
    if (!numbering) return posts;
    if (String(posts.length).length <= digits) return posts.map((post, i) => `${post}\n\n${i + 1}/${posts.length}`);
    digits = String(posts.length).length;
  }
}

function pack(text: string, budget: number, measure: (text: string) => number): string[] {
  const pieces: Piece[] = [];
  text
    .split(/\n[ \t]*\n/)
    .map((para) => para.trim())
    .filter(Boolean)
    .forEach((para, index) => {
      const joiner = index === 0 ? '' : '\n\n';
      if (measure(para) <= budget) return pieces.push({text: para, joiner});
      const sents = para.match(/[^.!?…]+(?:[.!?…]+["”’)]*|$)\s*/g)?.map((s) => s.trim()).filter(Boolean) || [para];
      sents.forEach((sentence, i) => {
        const sentenceJoiner = i === 0 ? joiner : ' ';
        if (measure(sentence) <= budget) return pieces.push({text: sentence, joiner: sentenceJoiner});
        sentence.split(/\s+/).forEach((word, j) => {
          const wordJoiner = j === 0 ? sentenceJoiner : ' ';
          if (measure(word) <= budget) return pieces.push({text: word, joiner: wordJoiner});
          for (let k = 0; k < word.length; k += budget) pieces.push({text: word.slice(k, k + budget), joiner: k ? '' : wordJoiner});
        });
      });
    });

  const posts: string[] = [];
  let current = '';
  for (const piece of pieces) {
    const next = current ? `${current}${piece.joiner || ' '}${piece.text}` : piece.text;
    if (current && measure(next) > budget) {
      posts.push(current);
      current = piece.text;
    } else current = next;
  }
  if (current) posts.push(current);
  return posts;
}
