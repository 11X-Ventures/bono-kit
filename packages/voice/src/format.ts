import {stringify} from 'yaml';
import {VOICE_KEYS, type Example, type Voice} from './schema';

/** The voice as a JSON string, keys in the spec's order. */
export function toJSON(voice: Voice): string {
  const out: Record<string, unknown> = {};
  for (const key of VOICE_KEYS) if (voice[key] !== undefined) out[key] = voice[key];
  for (const [key, value] of Object.entries(voice)) if (key.startsWith('x-')) out[key] = value;
  return `${JSON.stringify(out, null, 2)}\n`;
}

const exampleHeading = (example: Example, index: number) =>
  `### ${example.label || `Example ${index + 1}`}${example.channel ? ` (${example.channel})` : ''}`;

/** The voice as a voice.md file: fields in front matter, notes and examples in the body. */
export function toMarkdown(voice: Voice): string {
  const data: Record<string, unknown> = {};
  for (const key of VOICE_KEYS) {
    if (key === 'examples' || key === 'notes' || voice[key] === undefined) continue;
    data[key] = voice[key];
  }
  if (voice.pillars)
    data.pillars = voice.pillars.map((pillar) =>
      pillar.description || pillar.label.includes(':') ? pillar : pillar.label,
    );
  for (const [key, value] of Object.entries(voice)) if (key.startsWith('x-')) data[key] = value;

  const front = stringify(data, {lineWidth: 0}).trimEnd();
  const body: string[] = [];
  if (voice.notes) body.push(voice.notes);
  if (voice.examples?.length) {
    body.push('## Examples');
    voice.examples.forEach((example, index) => body.push(`${exampleHeading(example, index)}\n\n${example.text}`));
  }
  return `---\n${front}\n---\n${body.length ? `\n${body.join('\n\n')}\n` : ''}`;
}
