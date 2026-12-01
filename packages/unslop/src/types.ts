import type {Voice} from '@heybono/voice';

export type Severity = 'error' | 'warn';
export type SeveritySetting = Severity | 'off';

export const CHANNELS = ['generic', 'linkedin', 'x', 'threads', 'newsletter', 'blog'] as const;
export type Channel = (typeof CHANNELS)[number];

export interface Finding {
  rule: string;
  severity: Severity;
  message: string;
  /** Offsets into the text that was linted. `end` is exclusive. */
  start: number;
  end: number;
  /** 1-based. */
  line: number;
  column: number;
  endLine: number;
  endColumn: number;
  /** What to write instead, when there is one obvious fix. */
  suggestion?: string;
}

/** What a rule reports: a span and why. The linter adds severity and positions. */
export interface Hit {
  start: number;
  end: number;
  message: string;
  suggestion?: string;
}

export interface RuleContext {
  /** The whole text, as given. */
  raw: string;
  /** The same length as `raw`, with code, links, quotes, comments and front matter blanked out. Prose rules read this. */
  prose: string;
  /** Where the content starts in `raw`, after any front matter. */
  bodyStart: number;
  /** The content without front matter. Channel rules measure this. */
  body: string;
  channel: Channel;
  voice?: Voice;
  /** Extra words to treat as errors, from config, on top of the voice's `avoidWords`. */
  avoidWords: string[];
}

export interface Rule {
  id: string;
  description: string;
  severity: Severity;
  /** Only run for these channels. Runs everywhere when absent. */
  channels?: Channel[];
  check(ctx: RuleContext): Hit[];
}
