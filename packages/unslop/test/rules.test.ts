import {parseVoice} from '@heybono/voice';
import {describe, expect, it} from 'vitest';
import {lint, type Finding} from '../src';

const rules = (text: string, options: Parameters<typeof lint>[1] = {}) =>
  lint(text, options).findings.map((finding) => finding.rule);

const only = (text: string, rule: string, options: Parameters<typeof lint>[1] = {}): Finding[] =>
  lint(text, options).findings.filter((finding) => finding.rule === rule);

const marked = (text: string, finding: Finding | undefined) => (finding ? text.slice(finding.start, finding.end) : '');

describe('hype-words', () => {
  it('flags hype with a plainer word, across apostrophes, hyphens and case', () => {
    const text = 'This will Unlock growth. A real game changer. You won’t believe it.';
    const found = only(text, 'hype-words');
    expect(found.map((finding) => marked(text, finding))).toEqual(['Unlock', 'game changer', 'You won’t believe']);
    expect(found[0]?.suggestion).toBe('open up');
  });

  it('keeps whole words only and prefers the longer phrase', () => {
    expect(only('The unlocked door. Hackathon winners.', 'hype-words').map((f) => f.rule)).toEqual(['hype-words']);
    const text = 'We embark on a new chapter.';
    expect(only(text, 'hype-words').map((finding) => marked(text, finding))).toEqual(['embark on']);
  });
});

describe('not-x-but-y', () => {
  it.each([
    "It's not a tool. It's a teammate.",
    'This isn’t about money — it’s about time.',
    "AI isn't coming. It's already here.",
    'Leadership is less about answers and more about questions.',
    'It is not just a product, but a movement.',
  ])('flags "%s"', (text) => {
    expect(rules(text)).toContain('not-x-but-y');
  });

  it('leaves plain negation alone', () => {
    expect(rules("It's not ready yet. We ship Friday.")).not.toContain('not-x-but-y');
  });
});

describe('throat-clearing', () => {
  it('flags openers that announce the point', () => {
    const text = "Here's the thing: in today's fast-paced world, nobody reads. Let's dive in.";
    expect(only(text, 'throat-clearing').map((finding) => marked(text, finding))).toEqual([
      "Here's the thing",
      "in today's fast-paced world",
      "Let's dive in",
    ]);
  });
});

describe('fake-profound-ending', () => {
  it('only looks at the end', () => {
    expect(rules('Let that sink in. Then we shipped the fix on Monday and moved on to pricing.')).not.toContain(
      'fake-profound-ending',
    );
    expect(rules('We doubled revenue.\n\nLet that sink in.')).toContain('fake-profound-ending');
  });

  it('looks past a closing line of hashtags', () => {
    expect(rules('We doubled revenue.\n\nLet that sink in.\n\n#growth #startups')).toContain('fake-profound-ending');
  });

  it('flags engagement bait as the last line', () => {
    const text = 'We cut the price in half and churn fell.\n\nThoughts?';
    expect(marked(text, only(text, 'fake-profound-ending')[0])).toBe('Thoughts?');
  });
});

describe('punctuation', () => {
  it('flags dense em dashes, all but the first', () => {
    const text = 'We shipped — finally — after a year — and it worked.';
    expect(only(text, 'em-dash-density')).toHaveLength(2);
    expect(rules('One dash — here, in a long enough sentence to be fine for anyone reading it.')).not.toContain(
      'em-dash-density',
    );
  });

  it('flags lines that trail off', () => {
    const text = 'And then it happened...\nThe rest is clear.';
    expect(marked(text, only(text, 'ellipsis-ending')[0])).toBe('...');
  });

  it('flags emoji past three and emoji bullets', () => {
    expect(only('Big news 🚀🔥💯✨', 'emoji-spam')).toHaveLength(1);
    expect(only('Steps:\n✅ one\n✅ two\n✅ three', 'emoji-spam')).toHaveLength(3);
    expect(rules('Shipped 🚀 Copyright © 2026')).not.toContain('emoji-spam');
  });

  it('allows fewer hashtags on X', () => {
    const text = 'Post #one #two #three';
    expect(rules(text)).not.toContain('hashtag-spam');
    expect(only(text, 'hashtag-spam', {channel: 'x'})).toHaveLength(1);
    expect(rules('# A heading\n\nIssue #12 and C# are fine.')).not.toContain('hashtag-spam');
  });
});

describe('structure', () => {
  it('flags rhetorical question openers', () => {
    expect(rules('Ever wondered why startups fail? Here is one reason.')).toContain('rhetorical-question-opener');
    expect(rules('Why did our launch fail? Pricing.')).not.toContain('rhetorical-question-opener');
  });

  it('flags drumrolls and repeated triplets', () => {
    expect(rules('Faster. Simpler. Better.')).toContain('triplet-lists');
    const text = 'It is fast, simple, and reliable. Teams feel calm, focused and happy. Users stay loyal, engaged, and vocal.';
    expect(only(text, 'triplet-lists')).toHaveLength(1);
  });

  it('flags filler adverbs', () => {
    expect(only('This is truly, genuinely great.', 'filler-adverbs')).toHaveLength(2);
  });
});

describe('what is not prose', () => {
  it('skips code, links, quotes and front matter', () => {
    const text = [
      '---',
      'title: Unlock everything',
      '---',
      'See `unlock()` and https://example.com/unlock-the-ultimate-guide.',
      '> Let that sink in, said nobody.',
      'He said "it is a game-changer" and left.',
      '```',
      'delve();',
      '```',
    ].join('\n');
    expect(lint(text).findings).toEqual([]);
  });
});

describe('voice.md', () => {
  const voice = parseVoice(`---
version: 1
name: Maya
vocabulary: [leverage, deep dive]
avoidWords: [synergy, circle back]
---
`);

  it('turns avoidWords into errors without double-reporting hype', () => {
    const result = lint('Lots of synergy here. Let us circle back.', {voice});
    expect(result.findings.map((finding) => [finding.rule, finding.severity])).toEqual([
      ['avoid-words', 'error'],
      ['avoid-words', 'error'],
    ]);
    expect(result.errorCount).toBe(2);
  });

  it('never flags the vocabulary', () => {
    expect(rules('We leverage a deep dive every week.', {voice})).toEqual([]);
    expect(rules('We leverage a deep dive every week.')).toEqual(['hype-words', 'hype-words']);
  });

  it('takes extra avoid words, allowed words and severities from options', () => {
    const result = lint('Truly a robust plan.', {
      avoidWords: ['robust'],
      rules: {'filler-adverbs': 'error'},
    });
    expect(result.findings.map((finding) => `${finding.rule}:${finding.severity}`)).toEqual([
      'filler-adverbs:error',
      'avoid-words:error',
    ]);
    expect(rules('Truly.', {allow: ['truly']})).toEqual([]);
    expect(rules('Truly.', {rules: {'filler-adverbs': 'off'}})).toEqual([]);
  });
});

describe('positions', () => {
  it('reports 1-based lines and columns', () => {
    const [finding] = lint('First line.\n  We will unlock it.').findings;
    expect(finding).toMatchObject({line: 2, column: 11, endLine: 2, endColumn: 17});
  });

  it('rejects unknown channels', () => {
    expect(() => lint('x', {channel: 'myspace' as never})).toThrow(/Unknown channel/);
  });
});
