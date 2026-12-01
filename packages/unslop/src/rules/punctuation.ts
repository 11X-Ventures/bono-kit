import {countWords, emoji, findAll} from '../text';
import type {Hit, Rule} from '../types';

const DASH = /—|(?<=\s)(?:–|--)(?=\s)/g;

export const emDashDensity: Rule = {
  id: 'em-dash-density',
  description: 'Too many em dashes for the length. AI drafts lean on them.',
  severity: 'warn',
  check({prose}) {
    const dashes = findAll(prose, DASH);
    const words = countWords(prose);
    if (!dashes.length || !words) return [];
    const per100 = (dashes.length / words) * 100;
    const tooMany = (dashes.length >= 3 && per100 > 1) || (dashes.length >= 2 && per100 > 3);
    if (!tooMany) return [];
    return dashes.slice(1).map((dash) => ({
      start: dash.start,
      end: dash.end,
      message: `${dashes.length} dashes in ${words} words. Keep one; use a full stop or a comma for the rest.`,
    }));
  },
};

export const ellipsisEnding: Rule = {
  id: 'ellipsis-ending',
  description: 'A line that trails off on "..." instead of ending on a whole sentence.',
  severity: 'warn',
  check({prose}) {
    const hits: Hit[] = [];
    for (const match of prose.matchAll(/(?:…|\.\.\.)[\s"”’)]*$/gm)) {
      const start = match.index ?? 0;
      const dots = match[0].trimEnd().replace(/["”’)]+$/, '');
      hits.push({start, end: start + dots.length, message: `Trails off on "${dots}". End on a whole sentence.`});
    }
    return hits;
  },
};

export const emojiSpam: Rule = {
  id: 'emoji-spam',
  description: 'More than three emoji, or emoji used as bullets.',
  severity: 'warn',
  check({prose}) {
    const all = emoji(prose);
    const hits: Hit[] = [];
    if (all.length > 3) {
      for (const item of all.slice(3))
        hits.push({
          start: item.start,
          end: item.end,
          message: `${all.length} emoji. Keep three at most, and only where they carry meaning.`,
        });
    }
    const bullets = all.filter((item) => /(^|\n)[ \t]*$/.test(prose.slice(Math.max(0, item.start - 20), item.start)));
    if (bullets.length >= 3) {
      for (const item of bullets)
        if (!hits.some((hit) => hit.start === item.start))
          hits.push({
            start: item.start,
            end: item.end,
            message: 'Emoji as bullets. Use plain line breaks or "-".',
          });
    }
    return hits;
  },
};

const HASHTAG = /(?<![\p{L}\p{N}_&#/])#[\p{L}][\p{L}\p{N}_]*/gu;

export const hashtagSpam: Rule = {
  id: 'hashtag-spam',
  description: 'More hashtags than the channel rewards: two on X, three elsewhere.',
  severity: 'warn',
  check({prose, channel}) {
    const tags = findAll(prose, HASHTAG);
    const max = channel === 'x' || channel === 'threads' ? 2 : 3;
    if (tags.length <= max) return [];
    return tags.slice(max).map((tag) => ({
      start: tag.start,
      end: tag.end,
      message: `${tags.length} hashtags. Keep ${max} at most, at the end.`,
      suggestion: '',
    }));
  },
};
