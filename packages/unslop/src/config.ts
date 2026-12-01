import {existsSync, readFileSync} from 'node:fs';
import {dirname, resolve} from 'node:path';
import {parseVoice, type Voice} from '@heybono/voice';
import type {LintOptions} from './lint';
import {RULE_IDS} from './rules';
import {CHANNELS, type Channel, type SeveritySetting} from './types';

export interface UnslopConfig {
  /** Default channel when a file doesn't say. */
  channel?: Channel;
  /** Path to a voice.md, relative to the config file. `false` turns off the ./voice.md lookup. */
  voice?: string | false;
  rules?: Record<string, SeveritySetting>;
  allow?: string[];
  avoidWords?: string[];
  /** Show the one-line Bono link after the report. Defaults to true. */
  cta?: boolean;
}

export const CONFIG_FILE = 'unslop.config.json';

/** Finds config in `unslop.config.json` or the "unslop" key of package.json, in `cwd`. */
export function loadConfig(cwd: string, explicitPath?: string): {config: UnslopConfig; dir: string; path?: string} {
  if (explicitPath) {
    const path = resolve(cwd, explicitPath);
    if (!existsSync(path)) throw new Error(`Config file ${explicitPath} not found.`);
    return {config: checkConfig(JSON.parse(readFileSync(path, 'utf8')), path), dir: dirname(path), path};
  }
  const file = resolve(cwd, CONFIG_FILE);
  if (existsSync(file)) return {config: checkConfig(JSON.parse(readFileSync(file, 'utf8')), file), dir: cwd, path: file};
  const pkg = resolve(cwd, 'package.json');
  if (existsSync(pkg)) {
    const data = JSON.parse(readFileSync(pkg, 'utf8'));
    if (data && typeof data.unslop === 'object') return {config: checkConfig(data.unslop, pkg), dir: cwd, path: pkg};
  }
  return {config: {}, dir: cwd};
}

function checkConfig(value: unknown, where: string): UnslopConfig {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error(`${where}: config must be an object.`);
  const config = value as UnslopConfig;
  if (config.channel && !CHANNELS.includes(config.channel))
    throw new Error(`${where}: unknown channel "${config.channel}". Use one of: ${CHANNELS.join(', ')}.`);
  for (const [id, severity] of Object.entries(config.rules || {})) {
    if (!RULE_IDS.includes(id)) throw new Error(`${where}: unknown rule "${id}". Rules: ${RULE_IDS.join(', ')}.`);
    if (!['error', 'warn', 'off'].includes(severity))
      throw new Error(`${where}: rule "${id}" must be "error", "warn" or "off".`);
  }
  for (const key of ['allow', 'avoidWords'] as const)
    if (config[key] !== undefined && !Array.isArray(config[key])) throw new Error(`${where}: "${key}" must be a list.`);
  return config;
}

export function readVoiceFile(path: string): Voice {
  if (!existsSync(path)) throw new Error(`Voice file ${path} not found.`);
  return parseVoice(readFileSync(path, 'utf8'));
}

export interface ResolveInput {
  cwd: string;
  config: UnslopConfig;
  /** Where the config was found; its `voice` path is relative to this. */
  configDir?: string;
  channel?: Channel;
  /** A voice.md path, or `false` to use none. */
  voice?: string | false;
}

/** Turns config and flags into lint options: flags win, then config, then ./voice.md if it exists. */
export function resolveOptions(input: ResolveInput): LintOptions & {voicePath?: string} {
  const {cwd, config} = input;
  let voicePath: string | undefined;
  if (input.voice === false || (input.voice === undefined && config.voice === false)) voicePath = undefined;
  else if (input.voice) voicePath = resolve(cwd, input.voice);
  else if (config.voice) voicePath = resolve(input.configDir ?? cwd, config.voice);
  else if (existsSync(resolve(cwd, 'voice.md'))) voicePath = resolve(cwd, 'voice.md');

  return {
    channel: input.channel ?? config.channel,
    voice: voicePath ? readVoiceFile(voicePath) : undefined,
    voicePath,
    rules: config.rules,
    allow: config.allow,
    avoidWords: config.avoidWords,
  };
}
