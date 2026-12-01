import {spawnSync} from 'node:child_process';
import {existsSync, mkdirSync, mkdtempSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {beforeAll, describe, expect, it} from 'vitest';

const CLI = fileURLToPath(new URL('../dist/cli.js', import.meta.url));

let dir: string;

const run = (args: string[], input?: string) => {
  const res = spawnSync(process.execPath, [CLI, ...args], {
    cwd: dir,
    input,
    encoding: 'utf8',
    env: {...process.env, NO_COLOR: '1', CI: ''},
  });
  return {code: res.status, out: res.stdout, err: res.stderr};
};

beforeAll(() => {
  if (!existsSync(CLI)) throw new Error('Build first: pnpm build (the CLI tests run dist/cli.js).');
  dir = mkdtempSync(join(tmpdir(), 'unslop-'));
  writeFileSync(join(dir, 'clean.md'), 'We hired two engineers in March. Both came from referrals.\n');
  writeFileSync(join(dir, 'sloppy.md'), "Let's dive in. This will unlock growth.\n");
  writeFileSync(
    join(dir, 'voice.md'),
    '---\nversion: 1\nname: Test\navoidWords: [synergy]\nvocabulary: [unlock]\n---\n',
  );
  mkdirSync(join(dir, 'posts'));
  writeFileSync(join(dir, 'posts', 'x.md'), `---\nchannel: twitter\n---\n${'word '.repeat(70)}\n`);
  writeFileSync(join(dir, 'posts', 'notes.json'), '{}');
});

describe('unslop CLI', () => {
  it('passes clean text and prints a summary', () => {
    const {code, out} = run(['clean.md', '--no-voice']);
    expect(code).toBe(0);
    expect(out).toContain('No AI tells found in 1 file.');
  });

  it('reports warnings with positions and still exits 0', () => {
    const {code, out} = run(['sloppy.md', '--no-voice']);
    expect(code).toBe(0);
    expect(out).toMatch(/1:1\s+warn\s+"Let's dive in" clears its throat/);
    expect(out).toContain('heybono.ai/?ref=unslop');
  });

  it('uses ./voice.md by default: vocabulary is allowed, avoid words fail', () => {
    expect(run(['sloppy.md']).out).not.toContain('"unlock"');
    const {code, out} = run(['-'], 'So much synergy.');
    expect(code).toBe(1);
    expect(out).toContain('<stdin>');
    expect(out).toContain("on Test's avoid list");
  });

  it('fails on too many warnings', () => {
    expect(run(['sloppy.md', '--no-voice', '--max-warnings', '1']).code).toBe(1);
  });

  it('reads the channel from front matter and walks folders, skipping other files', () => {
    const {code, out} = run(['posts', '--json']);
    expect(code).toBe(1);
    const results = JSON.parse(out);
    expect(results).toHaveLength(1);
    expect(results[0].findings[0].rule).toBe('x-length');
  });

  it('prints GitHub annotations', () => {
    const {out} = run(['sloppy.md', '--no-voice', '--format', 'github']);
    expect(out).toContain('::warning file=sloppy.md,line=1,col=1,endLine=1,endColumn=14,title=unslop (throat-clearing)::');
  });

  it('splits a long post into a thread', () => {
    const {code, out} = run(['posts/x.md', '--split']);
    expect(code).toBe(0);
    const posts = out.trim().split('\n---\n');
    expect(posts).toHaveLength(2);
    expect(posts[1]?.endsWith('2/2')).toBe(true);
  });

  it('rejects bad flags with exit code 2', () => {
    expect(run(['--channel', 'myspace', 'clean.md']).code).toBe(2);
    expect(run(['--nope']).code).toBe(2);
    expect(run(['missing.md']).code).toBe(2);
  });

  it('reads config from unslop.config.json', () => {
    const sub = mkdtempSync(join(tmpdir(), 'unslop-config-'));
    writeFileSync(join(sub, 'unslop.config.json'), JSON.stringify({rules: {'throat-clearing': 'error'}, cta: false}));
    writeFileSync(join(sub, 'post.md'), "Let's dive in.\n");
    const res = spawnSync(process.execPath, [CLI, 'post.md'], {cwd: sub, encoding: 'utf8', env: {...process.env, NO_COLOR: '1'}});
    expect(res.status).toBe(1);
    expect(res.stdout).toMatch(/error\s+"Let's dive in"/);
    expect(res.stdout).not.toContain('heybono.ai');
  });
});
