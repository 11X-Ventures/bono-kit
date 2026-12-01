export interface Span {
  start: number;
  end: number;
  text: string;
}

const FRONT_MATTER = /^\uFEFF?---[ \t]*\r?\n[\s\S]*?\r?\n---[ \t]*(?:\r?\n|$)/;

/** Spaces in place of every character but newlines, so offsets and line numbers stay put. */
const blank = (value: string) => value.replace(/[^\n]/g, ' ');

export function frontMatterLength(text: string): number {
  return FRONT_MATTER.exec(text)?.[0].length ?? 0;
}

/** Hides what isn't the writer's own prose: front matter, code, URLs, link targets, HTML comments and quoted lines. */
export function maskProse(text: string): string {
  const head = frontMatterLength(text);
  let out = blank(text.slice(0, head)) + text.slice(head);
  const hide = (pattern: RegExp) => {
    out = out.replace(pattern, (match) => blank(match));
  };
  hide(/```[\s\S]*?(?:```|$)/g);
  hide(/~~~[\s\S]*?(?:~~~|$)/g);
  hide(/`[^`\n]*`/g);
  hide(/<!--[\s\S]*?-->/g);
  hide(/\]\([^)\n]*\)/g);
  hide(/\bhttps?:\/\/[^\s)>\]]+/gi);
  hide(/^[ \t]*>.*$/gm);
  hide(/[“"][^“”"\n]{1,300}[”"]/g);
  return out;
}

/** Sentences with their offsets. A line break also ends a sentence, since posts use lines as sentences. */
export function sentences(text: string): Span[] {
  const out: Span[] = [];
  const pattern = /[^.!?…\n]+(?:[.!?…]+["”’)]*|(?=\n)|$)/g;
  for (const match of text.matchAll(pattern)) {
    const raw = match[0];
    const lead = raw.length - raw.trimStart().length;
    const trimmed = raw.trim();
    if (!trimmed) continue;
    const start = (match.index ?? 0) + lead;
    out.push({start, end: start + trimmed.length, text: trimmed});
  }
  return out;
}

/** Paragraphs (blocks between blank lines) with their offsets. */
export function paragraphs(text: string): Span[] {
  const out: Span[] = [];
  for (const match of text.matchAll(/[^\n]+(?:\n(?![ \t]*\n)[^\n]*)*/g)) {
    const raw = match[0];
    if (!raw.trim()) continue;
    const lead = raw.length - raw.trimStart().length;
    const start = (match.index ?? 0) + lead;
    const trimmed = raw.trim();
    out.push({start, end: start + trimmed.length, text: trimmed});
  }
  return out;
}

export const countWords = (text: string) => (text.match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu) || []).length;

const escapeRegex = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * A pattern for a word or phrase, matched as whole words, case-insensitive. Straight and curly apostrophes match each
 * other, a hyphen also matches a space, and spaces match any run of whitespace.
 */
export function phrasePattern(phrase: string): RegExp {
  const source = escapeRegex(phrase.trim())
    .replace(/['’]/g, "['’]")
    .replace(/\\?-/g, '[-\\s]?')
    .replace(/\s+/g, '\\s+');
  return new RegExp(`(?<![\\p{L}\\p{N}])${source}(?![\\p{L}\\p{N}])`, 'giu');
}

/** Every match of a pattern as a span. The pattern must be global. */
export function findAll(text: string, pattern: RegExp): Span[] {
  const out: Span[] = [];
  for (const match of text.matchAll(pattern)) {
    const start = match.index ?? 0;
    out.push({start, end: start + match[0].length, text: match[0]});
  }
  return out;
}

const segmenter = new Intl.Segmenter(undefined, {granularity: 'grapheme'});
const PICTOGRAPHIC = /\p{Extended_Pictographic}/u;
const NOT_EMOJI = new Set(['©', '®', '™']);

/** Emoji with their offsets, one per grapheme, so a flag or a skin tone counts once. */
export function emoji(text: string): Span[] {
  const out: Span[] = [];
  for (const {segment, index} of segmenter.segment(text)) {
    if (PICTOGRAPHIC.test(segment) && !NOT_EMOJI.has(segment))
      out.push({start: index, end: index + segment.length, text: segment});
  }
  return out;
}

/** 1-based line and column for an offset. */
export function position(text: string, offset: number): {line: number; column: number} {
  let line = 1;
  let lineStart = 0;
  for (let i = 0; i < offset && i < text.length; i++) {
    if (text[i] === '\n') {
      line++;
      lineStart = i + 1;
    }
  }
  return {line, column: offset - lineStart + 1};
}
