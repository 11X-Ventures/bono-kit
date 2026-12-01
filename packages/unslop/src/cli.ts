#!/usr/bin/env node
import {existsSync, readdirSync, readFileSync, statSync} from 'node:fs';
import {join, relative} from 'node:path';
import {parseArgs} from 'node:util';
import {normalizeChannel, splitVoiceFile} from '@heybono/voice';
import {CHANNEL_LIMITS, charLength, splitThread, xLength} from './channels';
import {loadConfig, resolveOptions} from './config';
import {formatGithub, formatJson, formatStylish, type FileResult} from './format';
import {lint} from './lint';
import {RULES} from './rules';
import {CHANNELS, type Channel} from './types';

const HELP = `unslop: find the AI tells in your writing

Usage
  unslop [files or folders...] [options]
  cat post.md | unslop --channel linkedin

Options
  --channel <c>        ${CHANNELS.join(' | ')}
                       (default: the file's front matter "channel", then config, then generic)
  --voice <file>       voice.md to follow (default: ./voice.md when it exists)
  --no-voice           don't use a voice.md
  --config <file>      config file (default: unslop.config.json, or "unslop" in package.json)
  --format <f>         stylish | json | github (default stylish)
  --json               same as --format json
  --max-warnings <n>   fail when there are more than n warnings
  --split              print the text as a thread for --channel x or threads, instead of checking it
  --list-rules         show every rule
  --no-cta             hide the Bono link after the report
  -h, --help           show this help
  -v, --version        show the version

Folders are searched for .md, .mdx and .txt files, except voice.md and *.voice.md. Exit code 1 means errors (or too many warnings).
Docs: https://github.com/11X-Ventures/bono-kit/tree/main/packages/unslop`;

const CTA = 'Want drafts that already sound like you? Bono learns your voice as you talk: https://heybono.ai/?ref=unslop';

const TEXT_FILE = /\.(md|mdx|markdown|txt)$/i;
const VOICE_FILE = /(^|\.)voice\.md$/i;
const SKIP_DIRS = new Set(['node_modules', '.git', 'dist', 'build', '.next']);

class UsageError extends Error {}

function version(): string {
  try {
    return JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version;
  } catch {
    return 'unknown';
  }
}

function expand(path: string): string[] {
  if (!existsSync(path)) throw new UsageError(`${path} not found.`);
  if (!statSync(path).isDirectory()) return [path];
  const out: string[] = [];
  for (const entry of readdirSync(path, {withFileTypes: true})) {
    if (entry.name.startsWith('.') && entry.isDirectory()) continue;
    if (entry.isDirectory() && SKIP_DIRS.has(entry.name)) continue;
    const full = join(path, entry.name);
    if (entry.isDirectory()) out.push(...expand(full));
    else if (TEXT_FILE.test(entry.name) && !VOICE_FILE.test(entry.name)) out.push(full);
  }
  return out.sort();
}

async function readStdin(): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const chunk of process.stdin) chunks.push(chunk as Buffer);
  return Buffer.concat(chunks).toString('utf8');
}

/** A channel named in the file's own front matter, like `channel: linkedin`. */
function channelInFile(text: string, file: string): Channel | undefined {
  let data: unknown;
  try {
    data = splitVoiceFile(text).data;
  } catch {
    return undefined;
  }
  const value = (data as Record<string, unknown> | null)?.channel;
  if (typeof value !== 'string') return undefined;
  const channel = normalizeChannel(value) as Channel;
  if (CHANNELS.includes(channel)) return channel;
  console.error(`${file}: unknown channel "${value}" in front matter; checking it as generic.`);
  return undefined;
}

function listRules() {
  const width = Math.max(...RULES.map((rule) => rule.id.length));
  for (const rule of RULES) {
    const where = rule.channels ? ` [${rule.channels.join(', ')}]` : '';
    console.log(`${rule.id.padEnd(width)}  ${rule.severity.padEnd(5)}  ${rule.description}${where}`);
  }
}

async function main() {
  const {values, positionals} = parseArgs({
    allowPositionals: true,
    options: {
      channel: {type: 'string', short: 'c'},
      voice: {type: 'string'},
      'no-voice': {type: 'boolean'},
      config: {type: 'string'},
      format: {type: 'string', short: 'f'},
      json: {type: 'boolean'},
      'max-warnings': {type: 'string'},
      split: {type: 'boolean'},
      'list-rules': {type: 'boolean'},
      'no-cta': {type: 'boolean'},
      help: {type: 'boolean', short: 'h'},
      version: {type: 'boolean', short: 'v'},
    },
  });

  if (values.version) return console.log(version());
  if (values.help) return console.log(HELP);
  if (values['list-rules']) return listRules();

  const format = values.json ? 'json' : values.format || 'stylish';
  if (!['stylish', 'json', 'github'].includes(format)) throw new UsageError('--format is stylish, json or github.');
  const flagChannel = values.channel ? (normalizeChannel(values.channel) as Channel) : undefined;
  if (flagChannel && !CHANNELS.includes(flagChannel))
    throw new UsageError(`Unknown --channel "${values.channel}". Use one of: ${CHANNELS.join(', ')}.`);
  const maxWarnings = values['max-warnings'] === undefined ? Infinity : Number(values['max-warnings']);
  if (Number.isNaN(maxWarnings) || maxWarnings < 0) throw new UsageError('--max-warnings takes a number.');

  const cwd = process.cwd();
  let loaded: ReturnType<typeof loadConfig>;
  let options: ReturnType<typeof resolveOptions>;
  try {
    loaded = loadConfig(cwd, values.config);
    options = resolveOptions({
      cwd,
      config: loaded.config,
      configDir: loaded.dir,
      channel: flagChannel,
      voice: values['no-voice'] ? false : values.voice,
    });
  } catch (err) {
    throw new UsageError((err as Error).message);
  }

  const inputs: Array<{file: string; text: string}> = [];
  const paths = positionals.filter((path) => path !== '-');
  if (positionals.includes('-') || (!paths.length && !process.stdin.isTTY))
    inputs.push({file: '<stdin>', text: await readStdin()});
  for (const path of paths)
    for (const file of expand(path)) inputs.push({file: relative(cwd, file) || file, text: readFileSync(file, 'utf8')});
  if (!inputs.length) return console.log(HELP);

  if (values.split) {
    if (inputs.length !== 1) throw new UsageError('--split takes one file (or stdin).');
    const input = inputs[0]!;
    const channel = flagChannel ?? channelInFile(input.text, input.file) ?? 'x';
    if (channel !== 'x' && channel !== 'threads') throw new UsageError('--split works for --channel x or threads.');
    let body = input.text;
    try {
      body = splitVoiceFile(input.text).body;
    } catch {
      // No front matter: split the whole text.
    }
    const posts =
      channel === 'threads'
        ? splitThread(body, {limit: CHANNEL_LIMITS.threads.post, measure: charLength})
        : splitThread(body);
    console.log(posts.join('\n---\n'));
    if (posts.length > 1) console.error(`${posts.length} posts. Each fits ${channel === 'x' ? 'X' : 'Threads'}.`);
    return;
  }

  const results: FileResult[] = inputs.map(({file, text}) => ({
    file,
    result: lint(text, {...options, channel: flagChannel ?? channelInFile(text, file) ?? options.channel}),
  }));

  const errors = results.reduce((sum, {result}) => sum + result.errorCount, 0);
  const warnings = results.reduce((sum, {result}) => sum + result.warningCount, 0);

  if (format === 'json') console.log(formatJson(results));
  else if (format === 'github') {
    const out = formatGithub(results);
    if (out) console.log(out);
    console.log(`unslop: ${errors} error(s), ${warnings} warning(s) in ${results.length} file(s).`);
  } else {
    const color = !!process.stdout.isTTY && !process.env.NO_COLOR;
    console.log(formatStylish(results, {color}));
    const ctaOn = !values['no-cta'] && loaded.config.cta !== false && !process.env.CI;
    if (ctaOn && errors + warnings > 0) console.log(`\n${color ? `\x1b[2m${CTA}\x1b[22m` : CTA}`);
  }

  if (errors > 0 || warnings > maxWarnings) process.exitCode = 1;
}

main().catch((err: Error & {code?: string}) => {
  const usage = err instanceof UsageError || err.code?.startsWith('ERR_PARSE_ARGS');
  console.error(usage ? err.message : `Error: ${err.stack || err.message}`);
  process.exit(usage ? 2 : 1);
});
