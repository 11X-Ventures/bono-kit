# @heybono/voice

`voice.md` is one file that says how you write. This package parses it, validates it, and compiles it into instructions for any AI model: a system prompt, a Cursor rule, or Claude instructions.

![compiling voice.md into a Cursor rule](https://raw.githubusercontent.com/11X-Ventures/bono-kit/main/assets/voice-demo.svg)

```bash
npm install @heybono/voice
# or run the CLI without installing
npx @heybono/voice --help
```

## A voice.md file

```markdown
---
version: 1
name: Maya Chen
summary: Second-time founder who writes about hiring for seed-stage teams.
audience: Founders of 2 to 20 person B2B startups.
tone: direct, warm, dry humour
style: Short paragraphs. Plain words. Numbers over adjectives.
pillars:
  - "Hiring: the first ten people"
  - "Founder-led sales: selling before there is a sales team"
vocabulary: [first ten, default alive]
avoidWords: [synergy, leverage, game-changer]
avoidTopics: [politics]
dos: [Open with a specific moment or number.]
donts: [No hashtags in the body.]
channels:
  linkedin: First line under 120 characters.
  x: One idea per post.
---

I write the way I talk to a founder over coffee.

## Examples

### First sales hire (linkedin)

We made our first sales hire in month 4. Too early.
```

Only `version` and `name` are required. The full format is in [SPEC.md](https://github.com/11X-Ventures/bono-kit/blob/main/SPEC.md), with a JSON Schema at `@heybono/voice/schema.json`.

## CLI

| Command | What it does |
|---|---|
| `heybono-voice init [file]` | Asks a few questions and writes `voice.md`. |
| `heybono-voice validate [file]` | Checks the file. Exit code 1 when it's invalid. |
| `heybono-voice compile [file] --target <t> [--channel <c>] [--examples <n>]` | Prints instructions for a model. Targets: `system`, `markdown`, `cursor-rule`, `claude`. |
| `heybono-voice json [file]` | Prints the voice as JSON. |
| `heybono-voice extract <samples...> --name "<name>" [--provider openai\|anthropic] [--model <m>]` | Drafts `voice.md` from your own writing, using `OPENAI_API_KEY` or `ANTHROPIC_API_KEY`. |

`[file]` defaults to `./voice.md`. Add `--out <path>` to write a file and `--force` to overwrite one.

Common uses:

```bash
# A Cursor rule the agent pulls in whenever it writes as you
npx @heybono/voice compile --target cursor-rule > .cursor/rules/voice.mdc

# Paste into ChatGPT custom instructions or a Claude Project
npx @heybono/voice compile --target system --channel linkedin
npx @heybono/voice compile --target claude >> CLAUDE.md
```

## API

```ts
import {readFileSync, writeFileSync} from 'node:fs';
import {parseVoice, safeParseVoice, compileVoice, toMarkdown, extractVoice} from '@heybono/voice';

const voice = parseVoice(readFileSync('voice.md', 'utf8')); // throws VoiceError with every problem

const {voice: maybe, issues} = safeParseVoice(text); // or get the problems back
for (const issue of issues) console.log(issue.level, issue.path, issue.message);

const system = compileVoice(voice, {target: 'system', channel: 'linkedin', maxExamples: 2});

const drafted = await extractVoice({
  samples: [post1, post2, {text: post3, channel: 'x'}],
  name: 'Maya Chen',
  provider: 'anthropic', // reads ANTHROPIC_API_KEY unless you pass apiKey
});
writeFileSync('voice.md', toMarkdown(drafted));
```

| Export | |
|---|---|
| `parseVoice(text)` | Parses and validates a `voice.md` file. Throws `VoiceError`. |
| `safeParseVoice(text)` | Same, returning `{voice?, issues}`. |
| `validateVoice(object)` | Validates and cleans a voice object (from JSON, a database, a form). Returns `{valid, issues, voice?}`. |
| `compileVoice(voice, {target, channel, maxExamples})` | Instructions for a model. |
| `toMarkdown(voice)` / `toJSON(voice)` | Writes the voice back out. |
| `extractVoice({samples, name, provider, model, apiKey})` | Drafts a voice from writing samples with your own key. |
| `VOICE_KEYS`, `LIMITS`, `KNOWN_CHANNELS` | The format's fields and limits. |

The validator accepts `snake_case` keys and a few aliases (`do`, `dont`, `avoid_words`) and normalises them, so hand-written files just work. Unknown keys are warnings, and keys starting with `x-` are kept for your own tools.

## Keep it up to date without the file

[Bono AI](https://heybono.ai/?ref=voice-readme) uses the same fields for its voice training and keeps them current from your conversations with it.

## License

MIT
