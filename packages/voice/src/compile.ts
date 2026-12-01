import {CHANNEL_LABEL, type Example, type Voice} from './schema';
import {normalizeChannel} from './validate';

export const COMPILE_TARGETS = ['system', 'markdown', 'cursor-rule', 'claude'] as const;
export type CompileTarget = (typeof COMPILE_TARGETS)[number];

export interface CompileOptions {
  /**
   * - `system`: plain text for a system prompt or custom instructions.
   * - `markdown`: headed Markdown, for docs or a `.md` instructions file.
   * - `cursor-rule`: a `.mdc` Cursor rule with front matter.
   * - `claude`: XML-tagged sections for CLAUDE.md or a Claude Project.
   */
  target?: CompileTarget;
  /** Only this channel's notes and examples, and say the text is for it. */
  channel?: string;
  /** At most this many examples. Defaults to 3. */
  maxExamples?: number;
}

interface Section {
  key: string;
  title: string;
  lines?: string[];
  text?: string;
}

const channelName = (channel: string) => CHANNEL_LABEL[channel] || channel;

const joinWords = (items: string[]) => items.map((item) => `"${item}"`).join(', ');

/** The voice as sections, in the order a writer needs them. Each target only changes the markup. */
function sections(voice: Voice, options: CompileOptions): Section[] {
  const channel = options.channel ? normalizeChannel(options.channel) : undefined;
  const out: Section[] = [];
  const add = (section: Section) => {
    if (section.text?.trim() || section.lines?.length) out.push(section);
  };

  add({key: 'audience', title: 'Audience', text: voice.audience});
  add({key: 'tone', title: 'Tone', text: voice.tone?.length ? `${voice.tone.join(', ')}.` : undefined});
  add({key: 'style', title: 'Style', text: voice.style});
  add({
    key: 'pillars',
    title: 'What they write about',
    lines: voice.pillars?.map((pillar) => (pillar.description ? `${pillar.label}: ${pillar.description}` : pillar.label)),
  });
  add({
    key: 'vocabulary',
    title: 'Words they use',
    text: voice.vocabulary?.length ? `Use their own words where they fit: ${joinWords(voice.vocabulary)}.` : undefined,
  });
  add({
    key: 'avoid',
    title: 'Avoid',
    lines: [
      ...(voice.avoidWords?.length
        ? [`Never use these words: ${joinWords(voice.avoidWords)}. If one seems needed, rewrite the sentence.`]
        : []),
      ...(voice.avoidTopics?.length ? [`Stay away from these topics: ${voice.avoidTopics.join(', ')}.`] : []),
    ],
  });
  add({key: 'dos', title: 'Do', lines: voice.dos});
  add({key: 'donts', title: "Don't", lines: voice.donts});
  add({key: 'directives', title: 'Always', lines: voice.directives});

  const channels = Object.entries(voice.channels || {}).filter(([key]) => !channel || key === channel);
  add({
    key: 'channels',
    title: channel ? `On ${channelName(channel)}` : 'Per channel',
    lines: channel ? channels.map(([, note]) => note) : channels.map(([key, note]) => `${channelName(key)}: ${note}`),
  });
  add({key: 'notes', title: 'Notes', text: voice.notes});
  return out;
}

function pickExamples(voice: Voice, options: CompileOptions): Example[] {
  const max = options.maxExamples ?? 3;
  const all = voice.examples || [];
  if (!options.channel) return all.slice(0, max);
  const channel = normalizeChannel(options.channel);
  const forChannel = all.filter((example) => example.channel === channel);
  const rest = all.filter((example) => example.channel !== channel);
  return [...forChannel, ...rest].slice(0, max);
}

function intro(voice: Voice, options: CompileOptions): string {
  const channel = options.channel ? normalizeChannel(options.channel) : undefined;
  const target = channel ? ` for ${channelName(channel)}` : '';
  return [`Write as ${voice.name}${target}. Match their voice, not a generic AI voice.`, voice.summary]
    .filter(Boolean)
    .join(' ');
}

const EXAMPLES_LEAD = 'Samples of their writing. Copy the voice, rhythm and formatting, not the topics.';

const exampleTitle = (example: Example, index: number) =>
  [example.label || `Example ${index + 1}`, example.channel ? `(${channelName(example.channel)})` : '']
    .filter(Boolean)
    .join(' ');

function asSystem(voice: Voice, options: CompileOptions): string {
  const parts = [intro(voice, options)];
  for (const section of sections(voice, options)) {
    const body = section.lines ? section.lines.map((line) => `- ${line}`).join('\n') : section.text;
    parts.push(`${section.title}:\n${body}`);
  }
  const examples = pickExamples(voice, options);
  if (examples.length)
    parts.push(
      [
        EXAMPLES_LEAD,
        ...examples.map((example, index) => `--- ${exampleTitle(example, index)} ---\n${example.text}`),
        '---',
      ].join('\n\n'),
    );
  return `${parts.join('\n\n')}\n`;
}

function asMarkdown(voice: Voice, options: CompileOptions, level = 1): string {
  const h = (depth: number) => '#'.repeat(level + depth - 1);
  const parts = [`${h(1)} ${voice.name}'s voice`, intro(voice, options)];
  for (const section of sections(voice, options)) {
    const body = section.lines ? section.lines.map((line) => `- ${line}`).join('\n') : section.text;
    parts.push(`${h(2)} ${section.title}\n\n${body}`);
  }
  const examples = pickExamples(voice, options);
  if (examples.length) {
    parts.push(`${h(2)} Examples\n\n${EXAMPLES_LEAD}`);
    examples.forEach((example, index) => parts.push(`${h(3)} ${exampleTitle(example, index)}\n\n${example.text}`));
  }
  return `${parts.join('\n\n')}\n`;
}

const yamlString = (value: string) => JSON.stringify(value);

function asCursorRule(voice: Voice, options: CompileOptions): string {
  const channel = options.channel ? ` on ${channelName(normalizeChannel(options.channel))}` : '';
  const description = `Write in ${voice.name}'s voice${channel}. Use for posts, emails, docs and any copy written as ${voice.name}.`;
  return `---\ndescription: ${yamlString(description)}\nalwaysApply: false\n---\n\n${asMarkdown(voice, options)}`;
}

const escapeXml = (value: string) => value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const attr = (value: string) => escapeXml(value).replace(/"/g, '&quot;');

function asClaude(voice: Voice, options: CompileOptions): string {
  const parts = [`<voice name="${attr(voice.name)}">`, escapeXml(intro(voice, options))];
  for (const section of sections(voice, options)) {
    const body = section.lines ? section.lines.map((line) => `- ${line}`).join('\n') : section.text || '';
    parts.push(`<${section.key}>\n${escapeXml(body)}\n</${section.key}>`);
  }
  const examples = pickExamples(voice, options);
  if (examples.length) {
    const items = examples.map((example, index) => {
      const attrs = [`label="${attr(example.label || `Example ${index + 1}`)}"`];
      if (example.channel) attrs.push(`channel="${attr(example.channel)}"`);
      return `<example ${attrs.join(' ')}>\n${escapeXml(example.text)}\n</example>`;
    });
    parts.push(`<examples>\n${EXAMPLES_LEAD}\n${items.join('\n')}\n</examples>`);
  }
  parts.push('</voice>');
  return `${parts.join('\n\n')}\n`;
}

/** Turns a voice into instructions for an AI model. */
export function compileVoice(voice: Voice, options: CompileOptions = {}): string {
  switch (options.target ?? 'system') {
    case 'system':
      return asSystem(voice, options);
    case 'markdown':
      return asMarkdown(voice, options);
    case 'cursor-rule':
      return asCursorRule(voice, options);
    case 'claude':
      return asClaude(voice, options);
    default:
      throw new Error(`Unknown target "${String(options.target)}". Use one of: ${COMPILE_TARGETS.join(', ')}.`);
  }
}
