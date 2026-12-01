import {countWords, findAll, paragraphs, phrasePattern, sentences} from '../text';
import type {Hit, Rule} from '../types';

/** Hype and AI-favourite words, with a plainer word where there is one. Inflections are listed so the fix fits. */
export const HYPE_WORDS: Record<string, string | undefined> = {
  'game-changer': undefined,
  'game-changers': undefined,
  'game-changing': undefined,
  unlock: 'open up',
  unlocks: 'opens up',
  unlocked: 'opened up',
  unlocking: 'opening up',
  unleash: 'use',
  unleashes: 'uses',
  'level up': 'improve',
  supercharge: 'speed up',
  supercharged: 'faster',
  skyrocket: 'grow fast',
  skyrocketed: 'grew fast',
  'mind-blowing': undefined,
  "you won't believe": undefined,
  'crush it': undefined,
  'the secret to': 'how to',
  secrets: undefined,
  hacks: 'tips',
  'growth hack': undefined,
  'life hack': 'tip',
  ultimate: undefined,
  delve: 'look',
  delves: 'looks',
  delving: 'looking',
  'dive deep': 'look closely',
  'deep dive': 'close look',
  tapestry: undefined,
  'a testament to': 'proof of',
  elevate: 'improve',
  elevates: 'improves',
  embark: 'start',
  'embark on': 'start',
  seamless: 'smooth',
  seamlessly: 'smoothly',
  'cutting-edge': 'new',
  revolutionize: 'change',
  revolutionise: 'change',
  revolutionary: 'new',
  groundbreaking: 'new',
  transformative: undefined,
  'harness the power of': 'use',
  'navigate the complexities of': 'handle',
  'ever-evolving': 'changing',
  'ever-changing': 'changing',
  'in the realm of': 'in',
  'paradigm shift': 'shift',
  synergy: undefined,
  synergies: undefined,
  utilize: 'use',
  utilise: 'use',
  leverage: 'use',
  leveraging: 'using',
  empower: 'help',
  empowers: 'helps',
  empowering: undefined,
  unparalleled: undefined,
  pivotal: 'key',
  meticulous: 'careful',
  meticulously: 'carefully',
  'next-level': undefined,
};

const hypePatterns = Object.entries(HYPE_WORDS).map(([word, suggestion]) => ({
  word,
  suggestion,
  pattern: phrasePattern(word),
}));

export const hypeWords: Rule = {
  id: 'hype-words',
  description: 'Hype words and the words AI drafts reach for: "unlock", "game-changer", "delve", "leverage".',
  severity: 'warn',
  check({prose}) {
    const hits: Hit[] = [];
    for (const {word, suggestion, pattern} of hypePatterns) {
      for (const span of findAll(prose, pattern))
        hits.push({
          start: span.start,
          end: span.end,
          message: `"${span.text}" reads as hype${suggestion ? `; try "${suggestion}"` : ''}.`,
          suggestion,
        });
    }
    return dropInner(hits);
  },
};

/** When "embark" and "embark on" both match, keep the longer one. */
function dropInner(hits: Hit[]): Hit[] {
  return hits.filter(
    (hit) =>
      !hits.some(
        (other) =>
          other !== hit &&
          other.start <= hit.start &&
          other.end >= hit.end &&
          other.end - other.start > hit.end - hit.start,
      ),
  );
}

const A = "['’]";

export const NOT_X_BUT_Y: RegExp[] = [
  new RegExp(
    `\\b(it|this|that|success|leadership|growth)${A}?s not (just |only |about |really )?[^.?!\\n]{1,60}[.?!;,—–-]\\s*(it|this|that)${A}?s\\b`,
    'gi',
  ),
  new RegExp(
    `\\b(it|this|that) (isn${A}t|is not|wasn${A}t|was not) (just |only |about |really )?[^.?!\\n]{1,60}[.?!;,—–-]\\s*(it|this|that)${A}?s\\b`,
    'gi',
  ),
  new RegExp(`\\bisn${A}t coming[.?!]?\\s+it${A}s already here\\b`, 'gi'),
  /\b(less|not) about [^.?!\n]{1,50}?(,|—|–| and)\s*(more|all|everything) about\b/gi,
  /\bnot because [^.?!\n]{1,60}?[.,;—–]\s*(but )?because\b/gi,
  new RegExp(`\\bnot just [^.?!\\n]{1,50}?[,—–]?\\s*but (also )?`, 'gi'),
];

export const notXButY: Rule = {
  id: 'not-x-but-y',
  description: 'The "It\'s not X. It\'s Y." turn that AI drafts use to sound profound.',
  severity: 'warn',
  check({prose}) {
    const hits: Hit[] = [];
    for (const pattern of NOT_X_BUT_Y)
      for (const span of findAll(prose, pattern))
        hits.push({
          start: span.start,
          end: span.end,
          message: 'The "not X, it\'s Y" turn. Say what it is, once.',
        });
    return mergeOverlaps(hits);
  },
};

export const THROAT_CLEARING: RegExp[] = [
  new RegExp(`\\blet${A}s (dive|dig|jump|get) (in|into|right in)\\b`, 'gi'),
  new RegExp(`\\bhere${A}s the thing\\b`, 'gi'),
  new RegExp(`\\bhere${A}s (what|why) (nobody|no one|most people) (tells|talks|gets|knows)\\b`, 'gi'),
  new RegExp(`\\bhere${A}s why this matters\\b`, 'gi'),
  new RegExp(
    `\\bin today${A}s (fast[- ]paced |digital |ever[- ]changing |modern |rapidly evolving )?(world|landscape|age|era|economy)\\b`,
    'gi',
  ),
  /\bin a world where\b/gi,
  new RegExp(`\\blet${A}s be (honest|real|clear)\\b`, 'gi'),
  new RegExp(`\\bI${A}ll be honest\\b`, 'gi'),
  new RegExp(`\\bit${A}s no secret that\\b`, 'gi'),
  /\bpicture this\b/gi,
  /\bbuckle up\b/gi,
  /\bimagine a world\b/gi,
  /\bas we all know\b/gi,
  /\bwe need to talk about\b/gi,
  /\bunpopular opinion\b/gi,
  new RegExp(`\\bin this (post|article|thread|piece),? (I|we)${A}ll\\b`, 'gi'),
  /\bwithout further ado\b/gi,
  /\bstop scrolling\b/gi,
  /\b(a )?quick (story|thread)\s*[:👇🧵]/gu,
];

export const throatClearing: Rule = {
  id: 'throat-clearing',
  description: 'Openers that announce the point instead of making it: "Let\'s dive in", "Here\'s the thing".',
  severity: 'warn',
  check({prose}) {
    const hits: Hit[] = [];
    for (const pattern of THROAT_CLEARING)
      for (const span of findAll(prose, pattern))
        hits.push({start: span.start, end: span.end, message: `"${span.text}" clears its throat. Start with the point.`});
    return hits;
  },
};

export const FAKE_PROFOUND: RegExp[] = [
  /\blet that sink in\b/gi,
  /\bread that again\b/gi,
  new RegExp(`\\bthat${A}s the (real )?(lesson|secret|magic|point|difference)\\b`, 'gi'),
  /\band that makes all the difference\b/gi,
  /\bthe rest is history\b/gi,
  /\bfood for thought\b/gi,
  /\bthink about (that|it)[.!]?$/gim,
  /\bthat changes everything\b/gi,
  new RegExp(`\\bit${A}s (really )?that simple\\b`, 'gi'),
  /\bthe (choice|future) is yours\b/gi,
  /\bnever stop (learning|growing|building)\b/gi,
  /\bthe journey (is|continues)\b/gi,
  new RegExp(`\\bin the end,? it${A}s (all )?about\\b`, 'gi'),
  /\bat the end of the day\b/gi,
  /\bhere'?s to\b[^.?!\n]{0,40}[.!]?$/gim,
];

/** A closing block of hashtags isn't the ending; the paragraph before it is. */
const TAGS_ONLY = /^(?:\s*#[\p{L}][\p{L}\p{N}_]*)+\s*$/u;

const ENGAGEMENT_BAIT = /(^|\n)\s*(agree|thoughts|what do you think|who else)\?\s*$/gi;

export const fakeProfoundEnding: Rule = {
  id: 'fake-profound-ending',
  description: 'Endings that reach for depth or comments: "Let that sink in", "Thoughts?".',
  severity: 'warn',
  check({prose}) {
    const paras = paragraphs(prose).filter((para) => !TAGS_ONLY.test(para.text));
    const last = paras[paras.length - 1];
    if (!last) return [];
    const sents = sentences(prose.slice(last.start, last.end));
    const final = sents.length - 1;
    const from = final > 0 && countWords(sents[final]!.text) <= 3 ? final - 1 : final;
    const tailStart = last.start + (sents[Math.max(0, from)]?.start ?? 0);
    const tail = prose.slice(tailStart, last.end);
    const hits: Hit[] = [];
    for (const pattern of FAKE_PROFOUND)
      for (const span of findAll(tail, pattern))
        hits.push({
          start: tailStart + span.start,
          end: tailStart + span.end,
          message: `"${span.text}" is a fake-profound ending. End on the last real point.`,
        });
    for (const span of findAll(tail, ENGAGEMENT_BAIT)) {
      const text = span.text.trim();
      const start = tailStart + span.start + span.text.indexOf(text);
      hits.push({
        start,
        end: start + text.length,
        message: `"${text}" asks for comments without giving a reason. Ask a real question, or end on the point.`,
      });
    }
    return hits;
  },
};

export const FILLER_ADVERBS = [
  'truly',
  'incredibly',
  'absolutely',
  'genuinely',
  'literally',
  'undeniably',
  'fundamentally',
  'arguably',
  'profoundly',
  'remarkably',
  'deeply',
];
const fillerPatterns = FILLER_ADVERBS.map(phrasePattern);

export const fillerAdverbs: Rule = {
  id: 'filler-adverbs',
  description: 'Adverbs that add emphasis but no meaning: "truly", "incredibly", "genuinely".',
  severity: 'warn',
  check({prose}) {
    return fillerPatterns.flatMap((pattern) =>
      findAll(prose, pattern).map((span) => ({
        start: span.start,
        end: span.end,
        message: `"${span.text}" adds emphasis, not meaning. Cut it.`,
        suggestion: '',
      })),
    );
  },
};

export const QUESTION_OPENERS: RegExp[] = [
  /^(have you )?ever (wondered|thought about|asked yourself)\b/i,
  /^what if (I told you|you could)\b/i,
  /^did you know\b/i,
  /^are you (tired|struggling|still)\b/i,
  /^want to (know|learn|grow)\b/i,
  /^(what|why) (do|does) (most|so many)\b/i,
  /^struggling (to|with)\b/i,
  /^(ready|looking) to\b[^?]*\?$/i,
];

export const rhetoricalQuestionOpener: Rule = {
  id: 'rhetorical-question-opener',
  description: 'Opening on a rhetorical question: "Ever wondered why...?", "Did you know...?".',
  severity: 'warn',
  check({prose}) {
    const first = sentences(prose).find((sentence) => /[\p{L}\p{N}]/u.test(sentence.text));
    if (!first) return [];
    const text = first.text.replace(/^[#>*\-\s]+/, '');
    const offset = first.text.length - text.length;
    if (!QUESTION_OPENERS.some((pattern) => pattern.test(text))) return [];
    return [
      {
        start: first.start + offset,
        end: first.end,
        message: 'Opens on a rhetorical question. Open with the answer, a number or a moment instead.',
      },
    ];
  },
};

function mergeOverlaps(hits: Hit[]): Hit[] {
  const sorted = [...hits].sort((a, b) => a.start - b.start);
  const out: Hit[] = [];
  for (const hit of sorted) {
    const prev = out[out.length - 1];
    if (prev && hit.start < prev.end) prev.end = Math.max(prev.end, hit.end);
    else out.push({...hit});
  }
  return out;
}
