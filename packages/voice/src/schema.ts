/** The voice.md format version this package reads and writes. */
export const VOICE_VERSION = 1;

/** Channels with a name the format knows. Other keys under `channels` are allowed and kept. */
export const KNOWN_CHANNELS = ['linkedin', 'x', 'threads', 'newsletter', 'blog', 'email'] as const;
export type KnownChannel = (typeof KNOWN_CHANNELS)[number];

export const CHANNEL_LABEL: Record<string, string> = {
  linkedin: 'LinkedIn',
  x: 'X',
  threads: 'Threads',
  newsletter: 'the newsletter',
  blog: 'the blog',
  email: 'email',
};

export interface Pillar {
  label: string;
  description?: string;
}

export interface Example {
  /** A short name for the sample, shown as its heading. */
  label?: string;
  /** The channel it was written for, when it matters. */
  channel?: string;
  text: string;
}

export interface Voice {
  version: typeof VOICE_VERSION;
  /** Who is writing: a person or a brand. */
  name: string;
  /** One or two sentences on who they are and what they promise readers. */
  summary?: string;
  /** Who they write for. */
  audience?: string;
  /** A few words for how they sound: "direct", "warm", "dry humour". */
  tone?: string[];
  /** How the writing reads: sentence length, structure, formatting habits. */
  style?: string;
  /** The themes they keep coming back to. */
  pillars?: Pillar[];
  /** Words and phrases they actually use. */
  vocabulary?: string[];
  /** Words they never use. Linters treat these as errors. */
  avoidWords?: string[];
  /** Subjects they stay away from. */
  avoidTopics?: string[];
  dos?: string[];
  donts?: string[];
  /** Standing instructions that apply to everything they publish. */
  directives?: string[];
  /** Notes per channel, keyed by channel name (`linkedin`, `x`, `newsletter`, ...). */
  channels?: Record<string, string>;
  /** Samples of their real writing. */
  examples?: Example[];
  /** Free-form notes: everything in the body that is not an example. */
  notes?: string;
}

export const LIMITS = {
  name: 80,
  text: 600,
  item: 200,
  list: 30,
  pillars: 8,
  examples: 10,
  exampleText: 3000,
  channelNote: 600,
  notes: 4000,
} as const;

export const LIST_FIELDS = ['tone', 'vocabulary', 'avoidWords', 'avoidTopics', 'dos', 'donts', 'directives'] as const;
export type ListField = (typeof LIST_FIELDS)[number];

export const TEXT_FIELDS = ['summary', 'audience', 'style'] as const;
export type TextField = (typeof TEXT_FIELDS)[number];

/** Every top-level key the format defines, in the order they are written. */
export const VOICE_KEYS = [
  'version',
  'name',
  'summary',
  'audience',
  'tone',
  'style',
  'pillars',
  'vocabulary',
  'avoidWords',
  'avoidTopics',
  'dos',
  'donts',
  'directives',
  'channels',
  'examples',
  'notes',
] as const;
