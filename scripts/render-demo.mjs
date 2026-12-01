#!/usr/bin/env node
// Renders the README demos as animated SVG terminals from the real CLI output.
// Run after a build: pnpm demo
import {execFileSync} from 'node:child_process';
import {writeFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = process.argv.includes('--static') ? process.env.TMPDIR || '/tmp' : join(root, 'assets');
const CHAR = 7.85;
const LINE = 21;
const PAD = 20;
const TOP = 44;

const COLORS = {
  text: '#e6edf3',
  dim: '#8b949e',
  prompt: '#7ee787',
  error: '#ff7b72',
  warn: '#e3b341',
  file: '#79c0ff',
  heading: '#d2a8ff',
};

const escape = (value) => value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function run(cli, args) {
  try {
    return execFileSync(process.execPath, [join(root, cli), ...args], {
      cwd: root,
      encoding: 'utf8',
      env: {...process.env, NO_COLOR: '1', CI: ''},
    });
  } catch (err) {
    return err.stdout;
  }
}

/** One terminal line as colored runs: [[text, color], ...]. */
function unslopLine(line) {
  const finding = /^(\s+)(\d+:\d+)(\s+)(error|warn)(\s+)(.*?)(\s{2})(\S+)$/.exec(line);
  if (finding) {
    const [, a, where, b, level, c, message, d, rule] = finding;
    return [[a + where, COLORS.dim], [b], [level, level === 'error' ? COLORS.error : COLORS.warn], [c + message], [d + rule, COLORS.dim]];
  }
  if (line.startsWith('✖')) return [[line, COLORS.error]];
  if (line.startsWith('Want drafts')) return [[line, COLORS.dim]];
  if (/\.md$/.test(line)) return [[line, COLORS.file]];
  return [[line]];
}

function voiceLine(line) {
  if (/^#+ /.test(line)) return [[line, COLORS.heading]];
  if (line === '---' || /^(description|alwaysApply):/.test(line)) return [[line, COLORS.dim]];
  return [[line]];
}

const MAX_CHARS = 112;
const STATIC = process.argv.includes('--static');

/** Cuts a line to MAX_CHARS, keeping the colored runs intact up to the cut. */
function clip(runs) {
  let left = MAX_CHARS;
  const out = [];
  for (const [text, color] of runs) {
    if (left <= 0) break;
    const chars = [...text];
    if (chars.length > left) {
      out.push([`${chars.slice(0, left - 1).join('')}…`, color]);
      left = 0;
    } else {
      out.push([text, color]);
      left -= chars.length;
    }
  }
  return out;
}

function svg({command, lines, colorize, title}) {
  const rows = [[['$ ', COLORS.prompt], [command]], [['']], ...lines.map((line) => clip(colorize(line)))];
  const longest = Math.max(...rows.map((runs) => runs.reduce((sum, [text]) => sum + [...text].length, 0)));
  const width = Math.ceil(Math.max(640, longest * CHAR + PAD * 2));
  const height = TOP + rows.length * LINE + PAD;
  const body = rows
    .map((runs, i) => {
      const spans = runs
        .map(([text, color]) => `<tspan${color ? ` fill="${color}"` : ''}>${escape(text)}</tspan>`)
        .join('');
      const delay = i === 0 ? 0.2 : 0.9 + i * 0.09;
      return `<text x="${PAD}" y="${TOP + (i + 1) * LINE - 6}" style="animation-delay:${delay.toFixed(2)}s" xml:space="preserve">${spans}</text>`;
    })
    .join('\n  ');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="${escape(title)}">
  <style>
    text { font: 13px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; fill: ${COLORS.text}; ${STATIC ? '' : 'opacity: 0; animation: in 0.25s ease-out forwards; '}}
    @keyframes in { to { opacity: 1; } }
    @media (prefers-reduced-motion: reduce) { text { animation: none; opacity: 1; } }
  </style>
  <rect width="${width}" height="${height}" rx="10" fill="#0d1117"/>
  <circle cx="20" cy="18" r="6" fill="#ff5f57"/><circle cx="40" cy="18" r="6" fill="#febc2e"/><circle cx="60" cy="18" r="6" fill="#28c840"/>
  <text x="${width / 2}" y="22" text-anchor="middle" style="opacity:1;animation:none;fill:${COLORS.dim}">${escape(title)}</text>
  ${body}
</svg>
`;
}

const unslopOut = run('packages/unslop/dist/cli.js', [
  'examples/posts/sloppy.md',
  '--voice',
  'examples/founder.voice.md',
]).trimEnd();
writeFileSync(
  join(outDir, 'unslop-demo.svg'),
  svg({
    title: 'unslop',
    command: 'npx @heybono/unslop post.md --voice voice.md',
    lines: unslopOut.replace('examples/posts/sloppy.md', 'post.md').split('\n'),
    colorize: unslopLine,
  }),
);

const voiceOut = run('packages/voice/dist/cli.js', [
  'compile',
  'examples/founder.voice.md',
  '--target',
  'cursor-rule',
  '--channel',
  'linkedin',
  '--examples',
  '0',
]);
const voiceLines = voiceOut.split('\n').slice(0, 26);
writeFileSync(
  join(outDir, 'voice-demo.svg'),
  svg({
    title: 'heybono-voice',
    command: 'npx @heybono/voice compile --target cursor-rule --channel linkedin',
    lines: [...voiceLines, '…'],
    colorize: voiceLine,
  }),
);

console.log(`Wrote unslop-demo.svg and voice-demo.svg to ${outDir}`);
