import type {LintResult} from './lint';

export interface FileResult {
  file: string;
  result: LintResult;
}

interface StylishOptions {
  color?: boolean;
}

const paint = (on: boolean) => ({
  red: (s: string) => (on ? `\x1b[31m${s}\x1b[39m` : s),
  yellow: (s: string) => (on ? `\x1b[33m${s}\x1b[39m` : s),
  dim: (s: string) => (on ? `\x1b[2m${s}\x1b[22m` : s),
  bold: (s: string) => (on ? `\x1b[1m${s}\x1b[22m` : s),
  underline: (s: string) => (on ? `\x1b[4m${s}\x1b[24m` : s),
  green: (s: string) => (on ? `\x1b[32m${s}\x1b[39m` : s),
});

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`;

/** A terminal report, grouped by file, in the style of ESLint's. */
export function formatStylish(results: FileResult[], options: StylishOptions = {}): string {
  const c = paint(!!options.color);
  const lines: string[] = [];
  let errors = 0;
  let warnings = 0;
  for (const {file, result} of results) {
    errors += result.errorCount;
    warnings += result.warningCount;
    if (!result.findings.length) continue;
    lines.push(c.underline(file));
    const rows = result.findings.map((finding) => ({
      where: `${finding.line}:${finding.column}`,
      level: finding.severity === 'error' ? 'error' : 'warn',
      message: finding.message,
      rule: finding.rule,
    }));
    const whereWidth = Math.max(...rows.map((row) => row.where.length));
    for (const row of rows) {
      const level = row.level === 'error' ? c.red('error') : c.yellow('warn ');
      lines.push(`  ${c.dim(row.where.padEnd(whereWidth))}  ${level}  ${row.message}  ${c.dim(row.rule)}`);
    }
    lines.push('');
  }
  const total = errors + warnings;
  if (!total) lines.push(c.green(`No AI tells found in ${plural(results.length, 'file')}.`));
  else {
    const summary = `✖ ${plural(total, 'problem')} (${plural(errors, 'error')}, ${plural(warnings, 'warning')})`;
    lines.push(c.bold(errors ? c.red(summary) : c.yellow(summary)));
  }
  return lines.join('\n');
}

export function formatJson(results: FileResult[]): string {
  return JSON.stringify(
    results.map(({file, result}) => ({
      file,
      errorCount: result.errorCount,
      warningCount: result.warningCount,
      findings: result.findings,
    })),
    null,
    2,
  );
}

const escapeData = (value: string) => value.replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A');
const escapeProperty = (value: string) => escapeData(value).replace(/:/g, '%3A').replace(/,/g, '%2C');

/** GitHub Actions workflow commands, so findings show up as annotations on the PR diff. */
export function formatGithub(results: FileResult[]): string {
  const lines: string[] = [];
  for (const {file, result} of results) {
    for (const finding of result.findings) {
      const props = [
        `file=${escapeProperty(file)}`,
        `line=${finding.line}`,
        `col=${finding.column}`,
        `endLine=${finding.endLine}`,
        `endColumn=${finding.endColumn}`,
        `title=${escapeProperty(`unslop (${finding.rule})`)}`,
      ].join(',');
      lines.push(`::${finding.severity === 'error' ? 'error' : 'warning'} ${props}::${escapeData(finding.message)}`);
    }
  }
  return lines.join('\n');
}
