export {lint, type LintOptions, type LintResult} from './lint';
export {CHANNEL_LIMITS, charLength, splitThread, threadParts, xLength, type SplitOptions} from './channels';
export {
  FAKE_PROFOUND,
  FILLER_ADVERBS,
  HYPE_WORDS,
  NOT_X_BUT_Y,
  QUESTION_OPENERS,
  RULE_IDS,
  RULES,
  THROAT_CLEARING,
} from './rules';
export type {UnslopConfig} from './config';
export {formatGithub, formatJson, formatStylish, type FileResult} from './format';
export {findAll, maskProse, phrasePattern, sentences, paragraphs, countWords} from './text';
export {
  CHANNELS,
  type Channel,
  type Finding,
  type Hit,
  type Rule,
  type RuleContext,
  type Severity,
  type SeveritySetting,
} from './types';
