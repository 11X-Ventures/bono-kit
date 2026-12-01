#!/usr/bin/env node
import {existsSync, readFileSync, writeFileSync} from 'node:fs';
import {basename, extname} from 'node:path';
import {createInterface} from 'node:readline/promises';
import {parseArgs} from 'node:util';
import {COMPILE_TARGETS, compileVoice, type CompileTarget} from './compile';
import {extractVoice, type Provider} from './extract';
import {toJSON, toMarkdown} from './format';
import {safeParseVoice, splitVoiceFile} from './parse';
import {VOICE_VERSION, type Voice} from './schema';
import {validateVoice, type VoiceIssue} from './validate';

const HELP = `heybono-voice: voice.md, an open format for how you write

Usage
  heybono-voice init [file]            Answer a few questions and write voice.md
  heybono-voice validate [file]        Check a voice.md file
  heybono-voice compile [file]         Turn voice.md into instructions for an AI model
  heybono-voice json [file]            Print voice.md as JSON
  heybono-voice extract <samples...>   Draft voice.md from your own writing, with your model API key

Options
  --target <t>     compile: ${COMPILE_TARGETS.join(' | ')} (default system)
  --channel <c>    compile: only this channel's notes, e.g. linkedin, x, newsletter
  --examples <n>   compile: at most n examples (default 3)
  --name <name>    extract: your name (required)
  --provider <p>   extract: openai | anthropic (default: whichever key is set)
  --model <m>      extract: the model to use
  --out <path>     write to a file instead of stdout ("-" for stdout)
  --force          overwrite an existing file
  -h, --help       show this help
  -v, --version    show the version

[file] defaults to ./voice.md. Spec: https://github.com/11X-Ventures/bono-kit/blob/main/SPEC.md
Want a voice that keeps learning from you? https://heybono.ai/?ref=voice-cli`;

class UsageError extends Error {}

function version(): string {
  try {
    return JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version;
  } catch {
    return 'unknown';
  }
}

function printIssues(file: string, issues: VoiceIssue[]) {
  for (const issue of issues) {
    const where = issue.path ? `${issue.path}: ` : '';
    console.error(`${file}  ${issue.level === 'error' ? 'error' : 'warning'}  ${where}${issue.message}`);
  }
}

function readVoiceFile(file: string): Voice {
  if (!existsSync(file)) throw new UsageError(`${file} not found. Run "heybono-voice init" to create one.`);
  const text = readFileSync(file, 'utf8');
  const {voice, issues} = safeParseVoice(text);
  if (!voice) {
    printIssues(file, issues);
    process.exit(1);
  }
  return voice;
}

function write(out: string | undefined, text: string, force: boolean) {
  if (!out || out === '-') {
    process.stdout.write(text);
    return;
  }
  if (existsSync(out) && !force) throw new UsageError(`${out} already exists. Use --force to overwrite it.`);
  writeFileSync(out, text);
  console.error(`Wrote ${out}`);
}

async function init(file: string, force: boolean) {
  if (existsSync(file) && !force) throw new UsageError(`${file} already exists. Use --force to start over.`);
  if (!process.stdin.isTTY) throw new UsageError('init asks questions, so run it in a terminal.');
  const rl = createInterface({input: process.stdin, output: process.stdout});
  const ask = async (question: string) => (await rl.question(`${question}\n> `)).trim();
  const list = (answer: string) =>
    answer
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean);

  console.log('A few questions about how you write. Press Enter to skip any of them.\n');
  const name = await ask('Your name, or your brand’s:');
  if (!name) {
    rl.close();
    throw new UsageError('A name is required.');
  }
  const fields: Record<string, unknown> = {
    version: VOICE_VERSION,
    name,
    summary: await ask('In a sentence: who are you and what do you write about?'),
    audience: await ask('Who do you write for?'),
    tone: list(await ask('Three to five words for how you sound (comma-separated), e.g. direct, warm, dry:')),
    style: await ask('How does your writing read? Sentence length, structure, formatting habits:'),
    pillars: list(await ask('The themes you keep coming back to (comma-separated):')),
    vocabulary: list(await ask('Words or phrases that are yours (comma-separated):')),
    avoidWords: list(await ask('Words you never use (comma-separated):')),
    avoidTopics: list(await ask('Topics you stay away from (comma-separated):')),
  };
  rl.close();

  const {voice, issues} = validateVoice(fields);
  if (!voice) {
    printIssues(file, issues);
    process.exit(1);
  }
  const hint =
    '\n<!-- Write notes about your voice here. Then paste two or three posts you wrote under "## Examples", each under its own "### Label (channel)" heading. -->\n\n## Examples\n';
  writeFileSync(file, `${toMarkdown(voice)}${hint}`);
  console.log(`\nWrote ${file}. Add a few samples of your writing under "## Examples", then run:`);
  console.log(`  npx @heybono/voice compile ${file} --target cursor-rule`);
}

function readSample(path: string) {
  if (!existsSync(path)) throw new UsageError(`${path} not found.`);
  let text = readFileSync(path, 'utf8');
  try {
    text = splitVoiceFile(text).body;
  } catch {
    // Not front matter: the whole file is the sample.
  }
  return {text: text.trim(), label: basename(path, extname(path))};
}

async function main() {
  const {values, positionals} = parseArgs({
    allowPositionals: true,
    options: {
      target: {type: 'string'},
      channel: {type: 'string'},
      examples: {type: 'string'},
      name: {type: 'string'},
      provider: {type: 'string'},
      model: {type: 'string'},
      out: {type: 'string', short: 'o'},
      force: {type: 'boolean', short: 'f'},
      help: {type: 'boolean', short: 'h'},
      version: {type: 'boolean', short: 'v'},
    },
  });

  if (values.version) return console.log(version());
  const [command, ...rest] = positionals;
  if (values.help || !command) return console.log(HELP);
  const file = rest[0] || 'voice.md';
  const force = !!values.force;

  switch (command) {
    case 'init':
      return init(file, force);
    case 'validate': {
      if (!existsSync(file)) throw new UsageError(`${file} not found.`);
      const {voice, issues} = safeParseVoice(readFileSync(file, 'utf8'));
      printIssues(file, issues);
      if (!voice) process.exit(1);
      const warnings = issues.length;
      console.error(`${file} is a valid voice.md${warnings ? ` (${warnings} warning${warnings > 1 ? 's' : ''})` : ''}.`);
      return;
    }
    case 'compile': {
      const target = (values.target || 'system') as CompileTarget;
      if (!COMPILE_TARGETS.includes(target))
        throw new UsageError(`Unknown --target "${target}". Use one of: ${COMPILE_TARGETS.join(', ')}.`);
      const maxExamples = values.examples === undefined ? undefined : Number(values.examples);
      if (maxExamples !== undefined && !(maxExamples >= 0)) throw new UsageError('--examples takes a number.');
      const text = compileVoice(readVoiceFile(file), {target, channel: values.channel, maxExamples});
      return write(values.out, text, force);
    }
    case 'json':
      return write(values.out, toJSON(readVoiceFile(file)), force);
    case 'extract': {
      if (!rest.length) throw new UsageError('Give one or more files with your writing: heybono-voice extract posts/*.md');
      if (!values.name) throw new UsageError('Add --name "Your Name".');
      const provider = values.provider as Provider | undefined;
      if (provider && provider !== 'openai' && provider !== 'anthropic')
        throw new UsageError('--provider is openai or anthropic.');
      const out = values.out ?? 'voice.md';
      if (out !== '-' && existsSync(out) && !force)
        throw new UsageError(`${out} already exists. Use --force, or --out another path.`);
      console.error(`Reading ${rest.length} sample${rest.length > 1 ? 's' : ''}...`);
      const voice = await extractVoice({
        samples: rest.map(readSample),
        name: values.name,
        provider,
        model: values.model,
      });
      write(out, toMarkdown(voice), true);
      if (out !== '-') console.error('This is a first draft. Read it, fix what is off, and keep it next to your content.');
      return;
    }
    default:
      throw new UsageError(`Unknown command "${command}". Run heybono-voice --help.`);
  }
}

main().catch((err: Error & {code?: string}) => {
  const usage = err instanceof UsageError || err.code?.startsWith('ERR_PARSE_ARGS');
  console.error(usage ? err.message : `Error: ${err.message}`);
  process.exit(usage ? 2 : 1);
});
