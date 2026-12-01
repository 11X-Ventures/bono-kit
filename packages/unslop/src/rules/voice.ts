import {findAll, phrasePattern} from '../text';
import type {Hit, Rule} from '../types';

export const avoidWords: Rule = {
  id: 'avoid-words',
  description: 'Words your voice.md (avoidWords) or config (avoidWords) says you never use.',
  severity: 'error',
  check({prose, voice, avoidWords}) {
    const words = [...new Set([...(voice?.avoidWords || []), ...avoidWords].map((word) => word.trim()).filter(Boolean))];
    const hits: Hit[] = [];
    for (const word of words) {
      for (const span of findAll(prose, phrasePattern(word)))
        hits.push({
          start: span.start,
          end: span.end,
          message: `"${span.text}" is on ${voice ? `${voice.name}'s` : 'your'} avoid list.`,
        });
    }
    return hits;
  },
};
