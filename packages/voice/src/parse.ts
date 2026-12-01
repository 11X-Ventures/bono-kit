import {parse as parseYaml} from 'yaml';
import {KNOWN_CHANNELS, type Example, type Voice} from './schema';
import {normalizeChannel, validateVoice, type VoiceIssue} from './validate';

export class VoiceError extends Error {
  readonly issues: VoiceIssue[];
  constructor(issues: VoiceIssue[]) {
    const errors = issues.filter((issue) => issue.level === 'error');
    super(
      `Invalid voice.md:\n${errors.map((issue) => `  ${issue.path ? `${issue.path}: ` : ''}${issue.message}`).join('\n')}`,
    );
    this.name = 'VoiceError';
    this.issues = issues;
  }
}

export interface ParseResult {
  voice?: Voice;
  issues: VoiceIssue[];
}

const FRONT_MATTER = /^\uFEFF?---[ \t]*\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/;
const EXAMPLES_HEADING = /^##[ \t]+examples[ \t]*$/im;
const KNOWN = new Set<string>([...KNOWN_CHANNELS, 'twitter']);

/** Splits a voice.md file into its front matter fields and its Markdown body, without checking either. */
export function splitVoiceFile(text: string): {data: unknown; body: string} {
  const match = FRONT_MATTER.exec(text);
  if (!match) throw new SyntaxError('A voice.md file starts with YAML front matter between two "---" lines.');
  return {data: parseYaml(match[1] ?? '') ?? {}, body: text.slice(match[0].length)};
}

/** Reads the body: everything outside `## Examples` is notes; each `### Label (channel)` inside it is one example. */
export function readBody(raw: string): {notes?: string; examples: Example[]} {
  const body = raw.replace(/<!--[\s\S]*?-->/g, '');
  const heading = EXAMPLES_HEADING.exec(body);
  if (!heading) return {notes: body.trim() || undefined, examples: []};

  const before = body.slice(0, heading.index);
  const rest = body.slice(heading.index + heading[0].length);
  const nextSection = /^##[ \t]+\S/m.exec(rest);
  const section = nextSection ? rest.slice(0, nextSection.index) : rest;
  const after = nextSection ? rest.slice(nextSection.index) : '';

  const examples: Example[] = [];
  const parts = section.split(/^###[ \t]+(.+)$/m);
  const lead = parts[0]?.trim();
  if (lead) examples.push({text: lead});
  for (let i = 1; i < parts.length; i += 2) {
    const text = (parts[i + 1] || '').trim();
    if (!text) continue;
    examples.push({...readExampleHeading((parts[i] || '').trim()), text});
  }

  const notes = [before.trim(), after.trim()].filter(Boolean).join('\n\n');
  return {notes: notes || undefined, examples};
}

function readExampleHeading(heading: string): Omit<Example, 'text'> {
  const match = /^(.*?)\s*\(([^()]+)\)\s*$/.exec(heading);
  const channel = match?.[2]?.trim().toLowerCase();
  if (match && channel && KNOWN.has(channel)) {
    const label = match[1]?.trim();
    return {...(label ? {label} : {}), channel: normalizeChannel(channel)};
  }
  return heading ? {label: heading} : {};
}

/** Parses and checks a voice.md file, returning problems instead of throwing. */
export function safeParseVoice(text: string): ParseResult {
  let split: {data: unknown; body: string};
  try {
    split = splitVoiceFile(text);
  } catch (err) {
    return {issues: [{path: '', message: (err as Error).message, level: 'error'}]};
  }
  const {data, body} = split;
  if (!data || typeof data !== 'object' || Array.isArray(data))
    return {issues: [{path: '', message: 'The front matter must be a set of fields.', level: 'error'}]};

  const fields = {...(data as Record<string, unknown>)};
  const fromBody = readBody(body);
  if (fromBody.examples.length) {
    const listed = Array.isArray(fields.examples) ? fields.examples : [];
    fields.examples = [...listed, ...fromBody.examples];
  }
  if (fromBody.notes) fields.notes = fields.notes ? `${String(fields.notes)}\n\n${fromBody.notes}` : fromBody.notes;

  const {voice, issues} = validateVoice(fields);
  return {voice, issues};
}

/** Parses a voice.md file. Throws `VoiceError` with every problem when it is not valid. */
export function parseVoice(text: string): Voice {
  const {voice, issues} = safeParseVoice(text);
  if (!voice) throw new VoiceError(issues);
  return voice;
}
