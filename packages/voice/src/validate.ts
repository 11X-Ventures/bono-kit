import {
  LIMITS,
  LIST_FIELDS,
  TEXT_FIELDS,
  VOICE_KEYS,
  VOICE_VERSION,
  type Example,
  type ListField,
  type Pillar,
  type Voice,
} from './schema';

export type IssueLevel = 'error' | 'warning';

export interface VoiceIssue {
  /** Where the problem is, like `pillars[2].label`. Empty for the whole file. */
  path: string;
  message: string;
  level: IssueLevel;
}

export interface ValidationResult {
  valid: boolean;
  issues: VoiceIssue[];
  /** The cleaned voice. Present whenever there are no errors. */
  voice?: Voice;
}

const ALIASES: Record<string, string> = {
  do: 'dos',
  dont: 'donts',
  doNot: 'donts',
  donT: 'donts',
  donTs: 'donts',
  words: 'vocabulary',
  avoid: 'avoidWords',
  bannedWords: 'avoidWords',
  topicsToAvoid: 'avoidTopics',
  instructions: 'directives',
  description: 'summary',
};

const CHANNEL_ALIASES: Record<string, string> = {twitter: 'x', 'x.com': 'x', 'twitter/x': 'x', substack: 'newsletter'};

const camel = (key: string) => key.trim().replace(/[-_\s']+([a-z0-9])/gi, (_m, char: string) => char.toUpperCase());

export const normalizeKey = (key: string) => {
  const name = camel(key);
  return ALIASES[name] || name;
};

export const normalizeChannel = (key: string) => {
  const name = key.trim().toLowerCase();
  return CHANNEL_ALIASES[name] || name;
};

const isObject = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === 'object' && !Array.isArray(value);

const asText = (value: unknown): string | undefined => {
  if (typeof value === 'string') return value.trim();
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  return undefined;
};

/** Checks a parsed voice and returns it cleaned: trimmed, de-duplicated, keys in the spec's order. */
export function validateVoice(input: unknown): ValidationResult {
  const issues: VoiceIssue[] = [];
  const error = (path: string, message: string) => issues.push({path, message, level: 'error'});
  const warn = (path: string, message: string) => issues.push({path, message, level: 'warning'});

  if (!isObject(input)) {
    error('', 'A voice must be an object of fields.');
    return {valid: false, issues};
  }

  const src: Record<string, unknown> = {};
  const extensions: Record<string, unknown> = {};
  for (const [rawKey, value] of Object.entries(input)) {
    if (rawKey.startsWith('x-')) {
      extensions[rawKey] = value;
      continue;
    }
    const key = normalizeKey(rawKey);
    if (!(VOICE_KEYS as readonly string[]).includes(key)) {
      warn(rawKey, `Unknown field "${rawKey}". Tools ignore it; prefix custom fields with "x-".`);
      continue;
    }
    src[key] = value;
  }

  const out: Partial<Voice> & Record<string, unknown> = {};

  if (src.version === undefined) error('version', `"version" is required. Use ${VOICE_VERSION}.`);
  else if (Number(src.version) !== VOICE_VERSION)
    error('version', `Version ${String(src.version)} is not supported. This package reads version ${VOICE_VERSION}.`);
  else out.version = VOICE_VERSION;

  const name = asText(src.name);
  if (!name) error('name', '"name" is required: the person or brand who is writing.');
  else if (name.length > LIMITS.name) error('name', `"name" is ${name.length} characters (max ${LIMITS.name}).`);
  else out.name = name;

  for (const field of TEXT_FIELDS) {
    if (src[field] === undefined || src[field] === null) continue;
    const text = asText(src[field]);
    if (text === undefined) error(field, `"${field}" must be text.`);
    else if (text.length > LIMITS.text) error(field, `"${field}" is ${text.length} characters (max ${LIMITS.text}).`);
    else if (text) out[field] = text;
  }

  for (const field of LIST_FIELDS) {
    const list = readList(field, src[field], error);
    if (list?.length) out[field] = list;
  }

  if (src.pillars !== undefined && src.pillars !== null) {
    const pillars = readPillars(src.pillars, error);
    if (pillars?.length) out.pillars = pillars;
  }

  if (src.channels !== undefined && src.channels !== null) {
    if (!isObject(src.channels)) error('channels', '"channels" must map a channel name to a note, like `linkedin: ...`.');
    else {
      const channels: Record<string, string> = {};
      for (const [rawKey, value] of Object.entries(src.channels)) {
        const key = normalizeChannel(rawKey);
        const note = asText(value);
        if (note === undefined) error(`channels.${rawKey}`, 'A channel note must be text.');
        else if (note.length > LIMITS.channelNote)
          error(`channels.${rawKey}`, `The note is ${note.length} characters (max ${LIMITS.channelNote}).`);
        else if (note) channels[key] = note;
      }
      if (Object.keys(channels).length) out.channels = channels;
    }
  }

  if (src.examples !== undefined && src.examples !== null) {
    const examples = readExamples(src.examples, error);
    if (examples?.length) out.examples = examples;
  }

  if (src.notes !== undefined && src.notes !== null) {
    const notes = asText(src.notes);
    if (notes === undefined) error('notes', '"notes" must be text.');
    else if (notes.length > LIMITS.notes) error('notes', `"notes" is ${notes.length} characters (max ${LIMITS.notes}).`);
    else if (notes) out.notes = notes;
  }

  const valid = !issues.some((issue) => issue.level === 'error');
  if (!valid) return {valid, issues};

  const voice = {} as Record<string, unknown>;
  for (const key of VOICE_KEYS) if (out[key] !== undefined) voice[key] = out[key];
  Object.assign(voice, extensions);
  return {valid, issues, voice: voice as unknown as Voice};
}

function readList(field: ListField, value: unknown, error: (path: string, message: string) => void) {
  if (value === undefined || value === null) return undefined;
  let items: unknown[];
  if (typeof value === 'string') items = field === 'tone' ? value.split(',') : [value];
  else if (Array.isArray(value)) items = value;
  else {
    error(field, `"${field}" must be a list.`);
    return undefined;
  }
  const seen = new Set<string>();
  const out: string[] = [];
  items.forEach((raw, index) => {
    const item = asText(raw);
    if (item === undefined) return error(`${field}[${index}]`, 'Each item must be text.');
    if (!item || seen.has(item.toLowerCase())) return;
    if (item.length > LIMITS.item)
      return error(`${field}[${index}]`, `This item is ${item.length} characters (max ${LIMITS.item}).`);
    seen.add(item.toLowerCase());
    out.push(item);
  });
  if (out.length > LIMITS.list) error(field, `"${field}" has ${out.length} items (max ${LIMITS.list}).`);
  return out;
}

function readPillars(value: unknown, error: (path: string, message: string) => void): Pillar[] | undefined {
  if (!Array.isArray(value)) {
    error('pillars', '"pillars" must be a list.');
    return undefined;
  }
  const seen = new Set<string>();
  const out: Pillar[] = [];
  value.forEach((raw, index) => {
    const path = `pillars[${index}]`;
    let label: string | undefined;
    let description: string | undefined;
    if (isObject(raw)) {
      label = asText(raw.label ?? raw.name ?? raw.title);
      description = asText(raw.description);
    } else {
      const text = asText(raw);
      if (text === undefined) return error(path, 'A pillar is text or `{label, description}`.');
      const split = text.indexOf(':');
      label = split > 0 ? text.slice(0, split).trim() : text;
      description = split > 0 ? text.slice(split + 1).trim() : undefined;
    }
    if (!label) return error(`${path}.label`, 'A pillar needs a label.');
    if (label.length > 80) return error(`${path}.label`, `The label is ${label.length} characters (max 80).`);
    if (description && description.length > LIMITS.item)
      return error(`${path}.description`, `The description is ${description.length} characters (max ${LIMITS.item}).`);
    if (seen.has(label.toLowerCase())) return;
    seen.add(label.toLowerCase());
    out.push(description ? {label, description} : {label});
  });
  if (out.length > LIMITS.pillars) error('pillars', `${out.length} pillars (max ${LIMITS.pillars}).`);
  return out;
}

function readExamples(value: unknown, error: (path: string, message: string) => void): Example[] | undefined {
  if (!Array.isArray(value)) {
    error('examples', '"examples" must be a list.');
    return undefined;
  }
  const out: Example[] = [];
  value.forEach((raw, index) => {
    const path = `examples[${index}]`;
    const src: Record<string, unknown> = isObject(raw) ? raw : {text: raw};
    const text = asText(src.text);
    if (!text) return error(`${path}.text`, 'An example needs its text.');
    if (text.length > LIMITS.exampleText)
      return error(`${path}.text`, `The example is ${text.length} characters (max ${LIMITS.exampleText}).`);
    const example: Example = {text};
    const label = asText(src.label);
    const channel = asText(src.channel);
    if (label) example.label = label;
    if (channel) example.channel = normalizeChannel(channel);
    out.push(example);
  });
  if (out.length > LIMITS.examples) error('examples', `${out.length} examples (max ${LIMITS.examples}).`);
  return out;
}
