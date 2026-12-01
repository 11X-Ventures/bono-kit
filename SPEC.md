# voice.md, version 1

`voice.md` describes how a person or a brand writes, in one file that people can edit and AI models can read. Keep it next to your content, commit it, and hand it to any tool that writes for you.

It does for writing what `AGENTS.md` does for code: one plain file instead of the same instructions pasted into every chat.

## The file

A `voice.md` file is Markdown with YAML front matter. The front matter holds the fields. The body holds free-form notes and samples of your writing.

```markdown
---
version: 1
name: Maya Chen
summary: Second-time founder who writes about hiring and early sales for seed-stage teams.
audience: Founders of 2 to 20 person B2B startups.
tone: direct, warm, dry humour
style: Short paragraphs, one idea each. Plain words. Numbers over adjectives.
pillars:
  - "Hiring: the first ten people and how to find them"
  - label: Founder-led sales
    description: Selling before there is a sales team.
vocabulary: [first ten, default alive, talk to users]
avoidWords: [synergy, leverage, game-changer]
avoidTopics: [politics, crypto prices]
dos:
  - Open with a specific moment or number.
donts:
  - No hashtags in the body.
directives:
  - Credit people by name when the idea is theirs.
channels:
  linkedin: First line under 120 characters. End with a question only when I want answers.
  x: One idea per post. No threads longer than five posts.
---

I write the way I talk to a founder over coffee: specific, a bit blunt, never preachy.

## Examples

### Hiring lesson (linkedin)

We made our first sales hire on month 4. Too early...

### On pricing (x)

Your first price is a guess. Your second price is a decision.
```

## Fields

Only `version` and `name` are required. Lists can be written as YAML lists or, for a single item, a plain string. `tone` also takes a comma-separated string.

| Field | Type | Limit | Meaning |
|---|---|---|---|
| `version` | `1` | | The format version. |
| `name` | text | 80 chars | Who is writing: a person or a brand. |
| `summary` | text | 600 chars | Who they are and what they promise readers. |
| `audience` | text | 600 chars | Who they write for. |
| `tone` | list | 30 items | A few words for how they sound. |
| `style` | text | 600 chars | How the writing reads: sentence length, structure, formatting habits. |
| `pillars` | list of `{label, description}` or `"Label: description"` | 8 | The themes they keep coming back to. |
| `vocabulary` | list | 30 items | Words and phrases they actually use. |
| `avoidWords` | list | 30 items | Words they never use. |
| `avoidTopics` | list | 30 items | Subjects they stay away from. |
| `dos` | list | 30 items | Things their writing always does. |
| `donts` | list | 30 items | Things their writing never does. |
| `directives` | list | 30 items | Standing instructions for everything they publish. |
| `channels` | map of channel to note | 600 chars a note | Notes for one channel. Known names: `linkedin`, `x`, `threads`, `newsletter`, `blog`, `email`. |
| `examples` | list of text or `{label, channel, text}` | 10, 3,000 chars each | Samples of their real writing. |
| `notes` | text | 4,000 chars | Anything else. In `voice.md` this is the body. |

List items are at most 200 characters. Duplicates (ignoring case) are dropped.

### Names readers may write differently

Tools should accept `snake_case` and `kebab-case` keys (`avoid_words`, `avoid-words`) and these aliases: `do` for `dos`, `dont` / `don'ts` / `do_not` for `donts`, `avoid` and `banned_words` for `avoidWords`, `topics_to_avoid` for `avoidTopics`, `instructions` for `directives`, `description` for `summary`. Under `channels`, `twitter` means `x`. Writers should use the names in the table.

### Custom fields

Keys that start with `x-` are yours: tools keep them and ignore them. Any other unknown key is a warning, not an error, so older tools can read newer files.

## The body

- Text under a `## Examples` heading is samples. Each `### Heading` starts one example. A channel in brackets at the end of the heading, like `### Hiring lesson (linkedin)`, sets the example's channel. Text under `## Examples` before the first `###` is one example without a label.
- The `## Examples` section ends at the next `##` heading.
- Everything else in the body becomes `notes`.
- Examples in the front matter come first, then the ones in the body.

## For tool authors

- Read the file with any YAML front matter parser, or use [`@heybono/voice`](packages/voice) (`parseVoice`, `validateVoice`, `compileVoice`).
- The JSON Schema for the front matter is at [`packages/voice/spec/voice.schema.json`](packages/voice/spec/voice.schema.json) and on npm as `@heybono/voice/schema.json`.
- When you generate text, treat `avoidWords` as hard rules and `examples` as the voice to match, not topics to repeat.
- When you check text, leave `vocabulary` alone even if a generic rule would flag it. [`@heybono/unslop`](packages/unslop) does this.
- Look for `voice.md` in the project root first.

## Reference implementation

[Bono AI](https://heybono.ai/?ref=voice-spec) keeps each user's voice up to date from their conversations with Bono and their published posts, and reads and writes this format. The spec is MIT-licensed: use it in any tool, open or closed.

## Changes

- **1** (2026): first version.
