import type {Rule} from '../types';
import {linkedinHook, linkedinLength, newsletterSubject, threadsPostLength, xPostLength} from './channels';
import {
  fakeProfoundEnding,
  fillerAdverbs,
  hypeWords,
  notXButY,
  rhetoricalQuestionOpener,
  throatClearing,
} from './phrases';
import {ellipsisEnding, emDashDensity, emojiSpam, hashtagSpam} from './punctuation';
import {tripletLists} from './structure';
import {avoidWords} from './voice';

export const RULES: Rule[] = [
  avoidWords,
  hypeWords,
  notXButY,
  throatClearing,
  fakeProfoundEnding,
  emDashDensity,
  ellipsisEnding,
  emojiSpam,
  hashtagSpam,
  rhetoricalQuestionOpener,
  tripletLists,
  fillerAdverbs,
  linkedinLength,
  linkedinHook,
  xPostLength,
  threadsPostLength,
  newsletterSubject,
];

export const RULE_IDS = RULES.map((rule) => rule.id);

export {HYPE_WORDS, FILLER_ADVERBS, NOT_X_BUT_Y, THROAT_CLEARING, FAKE_PROFOUND, QUESTION_OPENERS} from './phrases';
