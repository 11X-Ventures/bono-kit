# @heybono/unslop

A linter for AI-sounding writing. It finds the tells that make a post read like a model wrote it, plus the limits each channel enforces, and it follows your [`voice.md`](https://github.com/11X-Ventures/bono-kit/blob/main/SPEC.md).

![unslop flagging the AI tells in a LinkedIn draft](https://raw.githubusercontent.com/11X-Ventures/bono-kit/main/assets/unslop-demo.svg)

```bash
npx @heybono/unslop post.md --channel linkedin
```

No model, no network, no account. Rules are plain TypeScript you can read and change.

## Rules

| Rule | Default | Flags |
|---|---|---|
| `avoid-words` | error | Words on your `voice.md` `avoidWords` list or in config. |
| `hype-words` | warn | "unlock", "game-changer", "delve", "leverage", "seamless"... with a plainer word where there is one. |
| `not-x-but-y` | warn | "It's not X. It's Y.", "less about X, more about Y", "not just X, but Y". |
| `throat-clearing` | warn | "Here's the thing", "Let's dive in", "In today's fast-paced world". |
| `fake-profound-ending` | warn | "Let that sink in", "Read that again", and a bare "Thoughts?" as the last line. |
| `em-dash-density` | warn | More dashes than the length can carry. |
| `ellipsis-ending` | warn | Lines that trail off on "...". |
| `emoji-spam` | warn | More than three emoji, or emoji as bullets. |
| `hashtag-spam` | warn | More than three hashtags (two on X and Threads). |
| `rhetorical-question-opener` | warn | "Ever wondered...?", "Did you know...?" as the first line. |
| `triplet-lists` | warn | "Faster. Simpler. Better." and lists of three on repeat. |
| `filler-adverbs` | warn | "truly", "incredibly", "genuinely"... |
| `linkedin-length` | error | Over 3,000 characters. |
| `linkedin-hook` | warn | An opening line past the ~210 characters LinkedIn shows before "see more". |
| `x-length` | error | Over 280, counted the way X counts: links are 23, emoji and CJK are 2. Checks each post of a thread. |
| `threads-length` | error | Over 500 characters per post. |
| `newsletter-subject` | warn | A subject line (the first line) over 60 characters. |

Code, links, block quotes, quoted speech and front matter are skipped: the rules check your own words. Channel rules only run for their channel. `unslop --list-rules` prints this list.

## CLI

```bash
unslop [files or folders...] [options]
cat draft.txt | unslop --channel x
```

| Option | |
|---|---|
| `--channel <c>` | `generic`, `linkedin`, `x`, `threads`, `newsletter`, `blog`. Otherwise the file's own front matter (`channel: linkedin`), then config. |
| `--voice <file>` / `--no-voice` | The `voice.md` to follow. Defaults to `./voice.md` when it exists. |
| `--config <file>` | Defaults to `unslop.config.json`, or the `"unslop"` key in `package.json`. |
| `--format stylish\|json\|github` | `github` prints workflow annotations. `--json` is a shorthand. |
| `--max-warnings <n>` | Fail when there are more warnings than this. Errors always fail. |
| `--split` | Print the text as a thread that fits X (or Threads), instead of checking it. Lines of `---` force a break. |
| `--no-cta` | Hide the one-line Bono link after the report. It's also off in CI and with `"cta": false`. |

Folders are searched for `.md`, `.mdx` and `.txt` files, except `voice.md` and `*.voice.md`. Exit codes: `0` clean or warnings only, `1` errors (or too many warnings), `2` bad usage.

For a thread in one file, separate the posts with a line of `---` and each post is checked on its own.

## Config

```json
{
  "channel": "linkedin",
  "voice": "brand/voice.md",
  "rules": {
    "filler-adverbs": "off",
    "not-x-but-y": "error"
  },
  "allow": ["deep dive"],
  "avoidWords": ["circle back"],
  "cta": false
}
```

`allow` adds to your voice's `vocabulary`: words that are never flagged. `avoidWords` adds to its `avoidWords`.

## GitHub Action

```yaml
- uses: actions/checkout@v4
- uses: 11X-Ventures/bono-kit/action@v0
  with:
    channel: linkedin      # optional
    max-warnings: 10       # optional
```

On pull requests it checks the changed `.md`, `.mdx` and `.txt` files and annotates the diff. Pass `files:` to choose them yourself.

## API

```ts
import {lint, splitThread, xLength} from '@heybono/unslop';
import {parseVoice} from '@heybono/voice';

const {findings, errorCount} = lint(draft, {
  channel: 'linkedin',
  voice: parseVoice(voiceFile),
  rules: {'filler-adverbs': 'off'},
});
for (const f of findings) console.log(`${f.line}:${f.column} ${f.severity} ${f.message} (${f.rule})`);

xLength('Read this https://example.com 🚀'); // 36: the link counts as 23, the emoji as 2
splitThread(longText); // ['...\n\n1/3', '...\n\n2/3', '...\n\n3/3']
```

`lint` is pure, with no file system or network access, so it runs in the browser too. Each finding has `rule`, `severity`, `message`, `start`/`end` offsets, `line`/`column`, and a `suggestion` when there is one obvious fix.

### Your own rules

```ts
import {lint, findAll, type Rule} from '@heybono/unslop';

const noWeAreExcited: Rule = {
  id: 'we-are-excited',
  description: 'Announcements that open with excitement instead of news.',
  severity: 'warn',
  check: ({prose}) =>
    findAll(prose, /\bwe(?:'re| are) (?:so )?(?:excited|thrilled) to\b/gi).map((span) => ({
      ...span,
      message: 'Lead with the news, not the feeling.',
    })),
};

lint(text, {extraRules: [noWeAreExcited]});
```

## Drafts that pass from the start

[Bono AI](https://heybono.ai/?ref=unslop-readme) writes from a conversation with you, in your trained voice, and checks its own copy with rules like these.

## License

MIT
