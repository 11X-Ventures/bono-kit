import {describe, expect, it} from 'vitest';
import {lint, splitThread, threadParts, xLength} from '../src';

const rules = (text: string, channel: NonNullable<Parameters<typeof lint>[1]>['channel']) =>
  lint(text, {channel}).findings.map((finding) => finding.rule);

describe('xLength', () => {
  it('counts URLs as 23, emoji and CJK as 2', () => {
    expect(xLength('hello')).toBe(5);
    expect(xLength('see https://example.com/a/very/long/path/that/goes/on')).toBe(4 + 23);
    expect(xLength('www.example.com.')).toBe(23 + 1);
    expect(xLength('🚀')).toBe(2);
    expect(xLength('👩‍👩‍👧‍👦')).toBe(2);
    expect(xLength('日本')).toBe(4);
    expect(xLength('café — “quoted”')).toBe(15);
  });
});

describe('channel rules', () => {
  it('only run for their channel', () => {
    const long = 'word '.repeat(80);
    expect(rules(long, 'generic')).toEqual([]);
    expect(rules(long, 'x')).toEqual(['x-length']);
    expect(rules(long, 'threads')).toEqual([]);
  });

  it('check each post of a thread separated by ---', () => {
    const text = `${'a '.repeat(100)}\n---\n${'b '.repeat(200)}`;
    const found = lint(text, {channel: 'x'}).findings;
    expect(found).toHaveLength(1);
    expect(found[0]?.message).toMatch(/^Post 2 is 399 characters/);
    expect(found[0]?.line).toBe(3);
  });

  it('counts LinkedIn length after front matter and marks the overflow', () => {
    const text = `---\nchannel: linkedin\n---\n${'x'.repeat(3010)}`;
    const [finding] = lint(text, {channel: 'linkedin'}).findings.filter((f) => f.rule === 'linkedin-length');
    expect(finding?.severity).toBe('error');
    expect(finding?.end! - finding?.start!).toBe(10);
  });

  it('warns when the LinkedIn hook runs past "see more"', () => {
    expect(rules(`${'Long opening '.repeat(20)}\n\nBody.`, 'linkedin')).toEqual(['linkedin-hook']);
    expect(rules('Short hook.\n\nBody.', 'linkedin')).toEqual([]);
  });

  it('measures the newsletter subject without its prefix', () => {
    expect(rules('Subject: A short subject\n\nBody.', 'newsletter')).toEqual([]);
    expect(rules(`# ${'A very long subject line '.repeat(4)}\n\nBody.`, 'newsletter')).toEqual(['newsletter-subject']);
  });

  it('checks Threads at 500 characters', () => {
    expect(rules('a'.repeat(500), 'threads')).toEqual([]);
    expect(rules('a'.repeat(501), 'threads')).toEqual(['threads-length']);
  });
});

describe('threadParts', () => {
  it('splits on --- lines with offsets', () => {
    const text = 'one\n---\ntwo\n\n---\n';
    expect(threadParts(text)).toEqual([
      {start: 0, end: 3, text: 'one'},
      {start: 8, end: 11, text: 'two'},
    ]);
  });
});

describe('splitThread', () => {
  it('returns short text as it is', () => {
    expect(splitThread('  Short post.  ')).toEqual(['Short post.']);
    expect(splitThread('')).toEqual([]);
  });

  it('breaks at paragraphs, then sentences, and numbers the posts', () => {
    const para = (n: number) => `Paragraph ${n} has a sentence that runs on for a while. And another one after it.`;
    const text = [1, 2, 3, 4, 5, 6].map(para).join('\n\n');
    const posts = splitThread(text);
    expect(posts.length).toBeGreaterThan(1);
    posts.forEach((post, i) => {
      expect(xLength(post)).toBeLessThanOrEqual(280);
      expect(post.endsWith(`\n\n${i + 1}/${posts.length}`)).toBe(true);
    });
    expect(posts[0]?.startsWith('Paragraph 1 has')).toBe(true);
  });

  it('splits a single long sentence on words and keeps every word', () => {
    const text = Array.from({length: 120}, (_, i) => `w${i}`).join(' ');
    const posts = splitThread(text, {numbering: false});
    expect(posts.every((post) => xLength(post) <= 280)).toBe(true);
    expect(posts.join(' ').split(' ')).toHaveLength(120);
  });

  it('respects --- breaks and a custom limit', () => {
    expect(splitThread('one\n---\ntwo', {numbering: false})).toEqual(['one', 'two']);
    expect(splitThread('aaaa bbbb cccc', {limit: 9, numbering: false})).toEqual(['aaaa bbbb', 'cccc']);
  });

  it('reserves room for two-digit numbering', () => {
    const text = Array.from({length: 12}, (_, i) => `${'x'.repeat(250)}${i}.`).join('\n\n');
    const posts = splitThread(text);
    expect(posts).toHaveLength(12);
    expect(posts.every((post) => xLength(post) <= 280)).toBe(true);
    expect(posts[11]?.endsWith('12/12')).toBe(true);
  });
});
