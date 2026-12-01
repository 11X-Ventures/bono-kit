import {countWords, findAll, sentences} from '../text';
import type {Hit, Rule} from '../types';

/** "fast, simple, and reliable": three single words in a row, the AI's favourite rhythm. */
const WORD_TRIPLET = /(?<![\p{L}\p{N}])[\p{L}][\p{L}'’-]*, [\p{L}][\p{L}'’-]*,? (?:and|or) [\p{L}][\p{L}'’-]*(?![\p{L}\p{N}])/gu;

/** Word triplets allowed before the rule speaks up; people use the rhythm too, just not in every paragraph. */
const TRIPLETS_ALLOWED = 2;

export const tripletLists: Rule = {
  id: 'triplet-lists',
  description: 'Lists of three on repeat ("fast, simple, and reliable") and three-fragment drumrolls ("Faster. Simpler. Better.").',
  severity: 'warn',
  check({prose}) {
    const hits: Hit[] = [];

    const sents = sentences(prose);
    for (let i = 0; i + 2 < sents.length; i++) {
      const run = sents.slice(i, i + 3);
      if (!run.every((sentence) => countWords(sentence.text) <= 2 && /[.!]$/.test(sentence.text))) continue;
      const start = run[0]!.start;
      const end = run[2]!.end;
      if (prose.slice(start, end).split('\n').length > 3) continue;
      hits.push({start, end, message: 'Three-fragment drumroll. Make it one sentence that says why.'});
      i += 2;
    }

    const triplets = findAll(prose, WORD_TRIPLET);
    if (triplets.length > TRIPLETS_ALLOWED) {
      for (const triplet of triplets.slice(TRIPLETS_ALLOWED))
        hits.push({
          start: triplet.start,
          end: triplet.end,
          message: `${triplets.length} lists of three. Keep the one that matters, or name two.`,
        });
    }
    return hits;
  },
};
