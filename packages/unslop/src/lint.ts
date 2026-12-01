import type {Voice} from '@heybono/voice';
import {RULES} from './rules';
import {frontMatterLength, maskProse, position} from './text';
import {CHANNELS, type Channel, type Finding, type Rule, type SeveritySetting} from './types';

export interface LintOptions {
  /** Which channel the text is for. Turns on that channel's length rules. Defaults to `generic`. */
  channel?: Channel;
  /** A parsed voice.md: its `avoidWords` become errors and its `vocabulary` is never flagged. */
  voice?: Voice;
  /** Severity per rule id: `error`, `warn` or `off`. */
  rules?: Record<string, SeveritySetting>;
  /** Words and phrases never to flag, on top of the voice's `vocabulary`. */
  allow?: string[];
  /** Words to treat as errors, on top of the voice's `avoidWords`. */
  avoidWords?: string[];
  /** Your own rules, run after the built-in ones. */
  extraRules?: Rule[];
}

export interface LintResult {
  findings: Finding[];
  errorCount: number;
  warningCount: number;
}

const normalizeWords = (value: string) =>
  value
    .toLowerCase()
    .replace(/[’']/g, "'")
    .replace(/[-\s]+/g, ' ')
    .trim();

/** Checks text for AI-sounding writing and channel limits. Pure: no files, no network. */
export function lint(text: string, options: LintOptions = {}): LintResult {
  const channel = options.channel ?? 'generic';
  if (!CHANNELS.includes(channel)) throw new Error(`Unknown channel "${channel}". Use one of: ${CHANNELS.join(', ')}.`);

  const bodyStart = frontMatterLength(text);
  const ctx = {
    raw: text,
    prose: maskProse(text),
    bodyStart,
    body: text.slice(bodyStart),
    channel,
    voice: options.voice,
    avoidWords: options.avoidWords ?? [],
  };
  const allowed = [...(options.voice?.vocabulary || []), ...(options.allow || [])].map(normalizeWords).filter(Boolean);
  const isAllowed = (matched: string) => {
    const words = normalizeWords(matched);
    return !!words && allowed.some((phrase) => phrase === words || ` ${phrase} `.includes(` ${words} `));
  };

  const findings: Finding[] = [];
  for (const rule of [...RULES, ...(options.extraRules || [])]) {
    const setting = options.rules?.[rule.id] ?? rule.severity;
    if (setting === 'off') continue;
    if (rule.channels && !rule.channels.includes(channel)) continue;
    for (const hit of rule.check(ctx)) {
      if (rule.id !== 'avoid-words' && isAllowed(text.slice(hit.start, hit.end))) continue;
      const from = position(text, hit.start);
      const to = position(text, hit.end);
      findings.push({
        rule: rule.id,
        severity: setting,
        message: hit.message,
        start: hit.start,
        end: hit.end,
        line: from.line,
        column: from.column,
        endLine: to.line,
        endColumn: to.column,
        ...(hit.suggestion !== undefined ? {suggestion: hit.suggestion} : {}),
      });
    }
  }

  const avoided = findings.filter((finding) => finding.rule === 'avoid-words');
  const kept = findings.filter(
    (finding) =>
      finding.rule === 'avoid-words' ||
      !avoided.some((avoid) => avoid.start <= finding.start && avoid.end >= finding.end),
  );
  kept.sort((a, b) => a.start - b.start || a.rule.localeCompare(b.rule));
  const errorCount = kept.filter((finding) => finding.severity === 'error').length;
  return {findings: kept, errorCount, warningCount: kept.length - errorCount};
}
