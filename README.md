<h1 align="center">bono-kit</h1>

<p align="center">
  Open tools for writing that sounds like you, not like a model.<br>
  <code>voice.md</code> describes your voice. <code>unslop</code> checks a draft against it.
</p>

<p align="center">
  <a href="https://www.npmjs.com/package/@heybono/voice"><img src="https://img.shields.io/npm/v/@heybono/voice?label=%40heybono%2Fvoice" alt="@heybono/voice on npm"></a>
  <a href="https://www.npmjs.com/package/@heybono/unslop"><img src="https://img.shields.io/npm/v/@heybono/unslop?label=%40heybono%2Funslop" alt="@heybono/unslop on npm"></a>
  <a href="https://github.com/11X-Ventures/bono-kit/actions/workflows/ci.yml"><img src="https://github.com/11X-Ventures/bono-kit/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue" alt="MIT license"></a>
</p>

![unslop flagging the AI tells in a LinkedIn draft](assets/unslop-demo.svg)

## What's here

| Package | What it does |
|---|---|
| [`@heybono/voice`](packages/voice) | The `voice.md` format: one file that says how you write (tone, style, words you use and avoid, samples). Parse it, validate it, and compile it into a system prompt, a Cursor rule or Claude instructions. Optionally draft one from your past posts with your own model key. |
| [`@heybono/unslop`](packages/unslop) | A linter for AI-sounding writing. It flags hype words, "It's not X. It's Y.", throat-clearing openers, fake-profound endings, dash and emoji overuse, and LinkedIn, X, Threads and newsletter limits. It reads your `voice.md`, so your banned words fail the check and your own vocabulary is left alone. CLI, library and GitHub Action. |

Both run locally. `unslop` never calls a model, and `voice` only calls one when you run `extract` with your own key.

## Quick start

```bash
# Describe your voice (answer a few questions)
npx @heybono/voice init

# Use it everywhere: a Cursor rule, a system prompt, Claude instructions
npx @heybono/voice compile --target cursor-rule > .cursor/rules/voice.mdc
npx @heybono/voice compile --target system --channel linkedin | pbcopy

# Check a draft before you post it
npx @heybono/unslop post.md --channel linkedin

# Too long for X? Split it into a thread
npx @heybono/unslop post.md --channel x --split
```

Already have posts you wrote? Draft a `voice.md` from them (uses `OPENAI_API_KEY` or `ANTHROPIC_API_KEY`):

```bash
npx @heybono/voice extract posts/*.md --name "Maya Chen"
```

![compiling voice.md into a Cursor rule](assets/voice-demo.svg)

## In CI

Annotate pull requests to a content repo:

```yaml
# .github/workflows/unslop.yml
name: unslop
on: pull_request
jobs:
  unslop:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: 11X-Ventures/bono-kit/action@v0
        with:
          channel: linkedin   # or set "channel:" in each file's front matter
```

## The voice.md format

See [SPEC.md](SPEC.md). It's a small, MIT-licensed format: Markdown with YAML front matter, readable by people and models. Use it in any tool. A [JSON Schema](packages/voice/spec/voice.schema.json) is included for editors and validators, and [examples](examples) show two complete files.

## How Bono uses this

[Bono AI](https://heybono.ai/?ref=bono-kit) turns a 10-minute conversation into posts, blogs, carousels and newsletters in your voice. These packages are the open parts of how it does that:

- `voice.md` uses the same fields Bono's voice training does: tone, style, words you use, do's and don'ts, topics to avoid, standing instructions and pillars. The difference is that Bono updates its copy from every conversation you have with it.
- `unslop`'s rules started as the copy rules Bono applies to its own carousels and videos.

If you'd rather talk than maintain a file, [try Bono](https://heybono.ai/?ref=bono-kit). If you'd rather keep everything in your repo, these tools are yours.

Bono's AI apps plugin (MCP for Claude, ChatGPT, Cursor and more) lives at [11X-Ventures/bono-plugin](https://github.com/11X-Ventures/bono-plugin).

## Contributing

New rules, phrases, channels and compile targets are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

[MIT](LICENSE)
