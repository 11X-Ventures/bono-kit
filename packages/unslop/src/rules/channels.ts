import {CHANNEL_LIMITS, charLength, threadParts, xLength} from '../channels';
import type {Hit, Rule, RuleContext} from '../types';

/** The code-unit offset of the nth code point, so a span can start exactly where a limit is crossed. */
const offsetOfCodePoint = (text: string, n: number) => [...text].slice(0, n).join('').length;

function firstLine({body, bodyStart}: RuleContext) {
  const match = /^[ \t]*(\S.*)$/m.exec(body);
  if (!match) return undefined;
  const start = bodyStart + (match.index ?? 0) + match[0].indexOf(match[1]!);
  return {start, text: match[1]!.trimEnd()};
}

export const linkedinLength: Rule = {
  id: 'linkedin-length',
  description: `LinkedIn posts stop at ${CHANNEL_LIMITS.linkedin.post.toLocaleString('en-US')} characters.`,
  severity: 'error',
  channels: ['linkedin'],
  check({body, bodyStart}) {
    const text = body.trimEnd();
    const length = charLength(text);
    const max = CHANNEL_LIMITS.linkedin.post;
    if (length <= max) return [];
    return [
      {
        start: bodyStart + offsetOfCodePoint(text, max),
        end: bodyStart + text.length,
        message: `${length.toLocaleString('en-US')} characters; LinkedIn allows ${max.toLocaleString('en-US')}. Cut ${(length - max).toLocaleString('en-US')}.`,
      },
    ];
  },
};

export const linkedinHook: Rule = {
  id: 'linkedin-hook',
  description: `LinkedIn shows about ${CHANNEL_LIMITS.linkedin.hook} characters before "see more"; the first line has to land inside it.`,
  severity: 'warn',
  channels: ['linkedin'],
  check(ctx) {
    const line = firstLine(ctx);
    if (!line) return [];
    const length = charLength(line.text);
    const max = CHANNEL_LIMITS.linkedin.hook;
    if (length <= max) return [];
    return [
      {
        start: line.start,
        end: line.start + line.text.length,
        message: `The opening line is ${length} characters; LinkedIn shows about ${max} before "see more". Make the hook a short first line.`,
      },
    ];
  },
};

function perPost(ctx: RuleContext, max: number, measure: (text: string) => number, name: string): Hit[] {
  const parts = threadParts(ctx.body);
  const hits: Hit[] = [];
  parts.forEach((part, index) => {
    const length = measure(part.text);
    if (length <= max) return;
    const which = parts.length > 1 ? `Post ${index + 1} is` : 'This is';
    hits.push({
      start: ctx.bodyStart + part.start,
      end: ctx.bodyStart + part.end,
      message: `${which} ${length} characters as ${name} counts them (max ${max}). Cut it, or split it with "unslop --split".`,
    });
  });
  return hits;
}

export const xPostLength: Rule = {
  id: 'x-length',
  description: `X posts are ${CHANNEL_LIMITS.x.post} weighted characters: links count as ${CHANNEL_LIMITS.x.url}, emoji as 2. In a thread, separate posts with a line of ---.`,
  severity: 'error',
  channels: ['x'],
  check: (ctx) => perPost(ctx, CHANNEL_LIMITS.x.post, xLength, 'X'),
};

export const threadsPostLength: Rule = {
  id: 'threads-length',
  description: `Threads posts are ${CHANNEL_LIMITS.threads.post} characters. Separate posts in a thread with a line of ---.`,
  severity: 'error',
  channels: ['threads'],
  check: (ctx) => perPost(ctx, CHANNEL_LIMITS.threads.post, charLength, 'Threads'),
};

export const newsletterSubject: Rule = {
  id: 'newsletter-subject',
  description: `Inboxes cut subject lines at about ${CHANNEL_LIMITS.newsletter.subject} characters. The subject is the first line.`,
  severity: 'warn',
  channels: ['newsletter'],
  check(ctx) {
    const line = firstLine(ctx);
    if (!line) return [];
    const prefix = /^(?:subject:\s*|#+\s+)/i.exec(line.text)?.[0] || '';
    const subject = line.text.slice(prefix.length).trim();
    const length = charLength(subject);
    const max = CHANNEL_LIMITS.newsletter.subject;
    if (length <= max) return [];
    return [
      {
        start: line.start + prefix.length,
        end: line.start + line.text.length,
        message: `The subject is ${length} characters; most inboxes show about ${max}.`,
      },
    ];
  },
};
