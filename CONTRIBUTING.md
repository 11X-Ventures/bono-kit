# Contributing

Thanks for helping. Most useful contributions are small: a phrase that reads as AI, a false positive, a channel limit that changed, or a new compile target.

## Setup

```bash
pnpm install
pnpm check   # build, typecheck, test
```

Node 18.17 or newer and pnpm 8. The CLI tests run the built `dist/cli.js`, so build before `pnpm test`.

## Layout

- `packages/voice`: the `voice.md` parser, validator, compiler and CLI. The format itself is in [SPEC.md](SPEC.md) and `packages/voice/spec/voice.schema.json`; keep the three in step (a test checks the schema's fields against the code).
- `packages/unslop`: the linter. Each rule is a `Rule` in `src/rules/`, registered in `src/rules/index.ts`.
- `action/`: the GitHub Action.
- `examples/`: sample voice files and posts. CI checks that `examples/posts/clean.md` passes.

## Adding or changing an unslop rule

1. Put phrases in the lists in `src/rules/phrases.ts` when they fit an existing rule. Add a new rule only for a new kind of tell.
2. Every phrase needs a test that it's caught, and every rule needs a test that ordinary writing isn't. False positives cost more than misses: people turn noisy linters off.
3. Keep messages short and actionable: say what's wrong and what to do instead, in plain words.
4. Rules check `ctx.prose`, which has code, links, quotes and front matter blanked out. Channel rules measure `ctx.body`.
5. Run `pnpm demo` if the output format changed, and commit the updated SVGs in `assets/`.

## Changing the voice.md format

The format is versioned. Adding an optional field is fine in version 1. Renaming or removing a field, or changing what one means, needs a new version and a migration in the parser. Open an issue first.

## Releasing

Add a changeset with `pnpm changeset` in your PR. When it merges, the release workflow opens a "Version packages" PR; merging that publishes to npm with provenance.

## Code of conduct

Be kind and assume good intent. Maintainers may remove comments or contributors that aren't.
