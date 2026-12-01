import {readFileSync} from 'node:fs';
import {describe, expect, it} from 'vitest';
import {
  compileVoice,
  extractVoice,
  parseVoice,
  readJsonReply,
  safeParseVoice,
  toJSON,
  toMarkdown,
  validateVoice,
  VOICE_KEYS,
  VoiceError,
} from '../src';

const FILE = `---
version: 1
name: Maya Chen
summary: Second-time founder who writes about hiring.
audience: Founders of small B2B teams.
tone: direct, warm, dry humour
style: Short paragraphs.
pillars:
  - "Hiring: the first ten people"
  - label: Founder-led sales
    description: Selling before there is a sales team.
vocabulary: [first ten, default alive]
avoid_words: [synergy, leverage]
avoidTopics: politics
do: Open with a number.
"don'ts": [No hashtags in the body.]
channels:
  linkedin: First line under 120 characters.
  twitter: One idea per post.
x-team: growth
---

I write the way I talk over coffee.

<!-- a hint that is not part of the voice -->

## Examples

### Hiring lesson (linkedin)

We made our first sales hire on month 4.

### Pricing (twitter)

Your first price is a guess.

### Just a label

Another sample.

## Later notes

Keep it short.
`;

describe('parseVoice', () => {
  it('reads front matter, aliases, notes and examples', () => {
    const voice = parseVoice(FILE);
    expect(voice.name).toBe('Maya Chen');
    expect(voice.tone).toEqual(['direct', 'warm', 'dry humour']);
    expect(voice.pillars).toEqual([
      {label: 'Hiring', description: 'the first ten people'},
      {label: 'Founder-led sales', description: 'Selling before there is a sales team.'},
    ]);
    expect(voice.avoidWords).toEqual(['synergy', 'leverage']);
    expect(voice.avoidTopics).toEqual(['politics']);
    expect(voice.dos).toEqual(['Open with a number.']);
    expect(voice.donts).toEqual(['No hashtags in the body.']);
    expect(voice.channels).toEqual({linkedin: 'First line under 120 characters.', x: 'One idea per post.'});
    expect(voice.examples).toEqual([
      {label: 'Hiring lesson', channel: 'linkedin', text: 'We made our first sales hire on month 4.'},
      {label: 'Pricing', channel: 'x', text: 'Your first price is a guess.'},
      {label: 'Just a label', text: 'Another sample.'},
    ]);
    expect(voice.notes).toBe('I write the way I talk over coffee.\n\n## Later notes\n\nKeep it short.');
    expect((voice as unknown as Record<string, unknown>)['x-team']).toBe('growth');
  });

  it('throws VoiceError listing every problem', () => {
    expect(() => parseVoice('---\nname: ""\n---\n')).toThrow(VoiceError);
    try {
      parseVoice('---\nversion: 2\n---\n');
    } catch (err) {
      const paths = (err as VoiceError).issues.map((issue) => issue.path);
      expect(paths).toEqual(['version', 'name']);
    }
  });

  it('reports a missing front matter and bad YAML without throwing', () => {
    expect(safeParseVoice('# just markdown').issues[0]?.message).toMatch(/front matter/);
    expect(safeParseVoice('---\nname: [unclosed\n---\n').voice).toBeUndefined();
  });

  it('warns on unknown fields but stays valid', () => {
    const {voice, issues} = safeParseVoice('---\nversion: 1\nname: A\nfavouriteColour: blue\n---\n');
    expect(voice?.name).toBe('A');
    expect(issues).toEqual([expect.objectContaining({path: 'favouriteColour', level: 'warning'})]);
  });
});

describe('validateVoice', () => {
  it('enforces limits with paths', () => {
    const {valid, issues} = validateVoice({
      version: 1,
      name: 'A',
      vocabulary: ['ok', 'x'.repeat(201)],
      pillars: Array.from({length: 9}, (_, i) => `Pillar ${i}`),
      examples: [{label: 'empty'}],
    });
    expect(valid).toBe(false);
    expect(issues.map((issue) => issue.path)).toEqual(['vocabulary[1]', 'pillars', 'examples[0].text']);
  });

  it('drops blanks and case-insensitive repeats', () => {
    const {voice} = validateVoice({version: 1, name: 'A', vocabulary: ['Ship it', 'ship it', ' ', 'Done']});
    expect(voice?.vocabulary).toEqual(['Ship it', 'Done']);
  });
});

describe('the schema file', () => {
  it('lists the same fields as the code', () => {
    const schema = JSON.parse(readFileSync(new URL('../spec/voice.schema.json', import.meta.url), 'utf8'));
    expect(Object.keys(schema.properties).sort()).toEqual([...VOICE_KEYS].sort());
  });
});

describe('toMarkdown and toJSON', () => {
  it('round-trips through voice.md', () => {
    const voice = parseVoice(FILE);
    expect(parseVoice(toMarkdown(voice))).toEqual(voice);
  });

  it('writes keys in the spec order', () => {
    const keys = Object.keys(JSON.parse(toJSON(parseVoice(FILE))));
    expect(keys.slice(0, 4)).toEqual(['version', 'name', 'summary', 'audience']);
    expect(keys).toContain('x-team');
  });
});

describe('compileVoice', () => {
  const voice = parseVoice(FILE);

  it('writes a plain system prompt', () => {
    const text = compileVoice(voice);
    expect(text).toMatch(/^Write as Maya Chen\. Match their voice/);
    expect(text).toContain('Never use these words: "synergy", "leverage".');
    expect(text).toContain('- Founder-led sales: Selling before there is a sales team.');
    expect(text).toContain('--- Hiring lesson (LinkedIn) ---');
    expect(text).not.toMatch(/^# /m);
  });

  it('narrows to one channel and puts its examples first', () => {
    const text = compileVoice(voice, {channel: 'twitter', maxExamples: 1});
    expect(text).toContain('Write as Maya Chen for X.');
    expect(text).toContain('On X:\n- One idea per post.');
    expect(text).not.toContain('First line under 120');
    expect(text).toContain('Your first price is a guess.');
    expect(text).not.toContain('We made our first sales hire');
  });

  it('writes a Cursor rule with front matter', () => {
    const text = compileVoice(voice, {target: 'cursor-rule'});
    expect(text.startsWith('---\ndescription: "Write in Maya Chen\'s voice.')).toBe(true);
    expect(text).toContain('alwaysApply: false');
    expect(text).toContain("# Maya Chen's voice");
    expect(text).toContain('### Hiring lesson (LinkedIn)');
  });

  it('writes escaped XML for Claude', () => {
    const text = compileVoice({...voice, name: 'A & B <co>'}, {target: 'claude'});
    expect(text.startsWith('<voice name="A &amp; B &lt;co&gt;">')).toBe(true);
    expect(text).toContain('<tone>\ndirect, warm, dry humour.\n</tone>');
    expect(text).toContain('<example label="Hiring lesson" channel="linkedin">');
    expect(text.trim().endsWith('</voice>')).toBe(true);
  });

  it('rejects unknown targets', () => {
    expect(() => compileVoice(voice, {target: 'html' as never})).toThrow(/Unknown target/);
  });
});

describe('extractVoice', () => {
  const reply = {
    summary: 'Founder writing about hiring.',
    tone: ['direct', 'plain'],
    pillars: [{label: 'Hiring', description: 'x'.repeat(400)}],
    vocabulary: Array.from({length: 40}, (_, i) => `word ${i}`),
    name: 'Someone Else',
  };

  it('calls OpenAI with the samples and returns a valid, clamped voice', async () => {
    let sent: {url: string; body: Record<string, unknown>; auth: string} | undefined;
    const fakeFetch = (async (url: string, init: RequestInit) => {
      sent = {url, body: JSON.parse(String(init.body)), auth: (init.headers as Record<string, string>).authorization!};
      return new Response(JSON.stringify({choices: [{message: {content: JSON.stringify(reply)}}]}));
    }) as unknown as typeof fetch;

    const voice = await extractVoice({
      samples: ['Short post.', {text: 'A longer post about hiring.', channel: 'linkedin'}],
      name: 'Maya Chen',
      provider: 'openai',
      apiKey: 'sk-test',
      fetch: fakeFetch,
    });
    expect(sent?.url).toBe('https://api.openai.com/v1/chat/completions');
    expect(sent?.auth).toBe('Bearer sk-test');
    expect(JSON.stringify(sent?.body)).toContain('A longer post about hiring.');
    expect(voice.name).toBe('Maya Chen');
    expect(voice.vocabulary).toHaveLength(30);
    expect(voice.pillars?.[0]?.description).toHaveLength(200);
    expect(voice.examples?.[0]).toEqual({text: 'Short post.'});
  });

  it('reads Anthropic replies and fenced JSON', async () => {
    const fakeFetch = (async () =>
      new Response(
        JSON.stringify({content: [{type: 'text', text: '```json\n{"tone": "calm, exact"}\n```'}]}),
      )) as unknown as typeof fetch;
    const voice = await extractVoice({
      samples: ['A post.'],
      name: 'A',
      provider: 'anthropic',
      apiKey: 'k',
      fetch: fakeFetch,
    });
    expect(voice.tone).toEqual(['calm', 'exact']);
  });

  it('needs a key and a sample', async () => {
    await expect(extractVoice({samples: ['x'], name: 'A', provider: 'openai', apiKey: ''})).rejects.toThrow(
      /OPENAI_API_KEY/,
    );
    await expect(extractVoice({samples: [' '], name: 'A', apiKey: 'k'})).rejects.toThrow(/at least one sample/);
    expect(() => readJsonReply('no json here')).toThrow(/JSON object/);
  });
});
