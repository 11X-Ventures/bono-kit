import {LIMITS, VOICE_VERSION, type Example, type Voice} from './schema';
import {validateVoice} from './validate';

export type Provider = 'openai' | 'anthropic';

export const DEFAULT_MODELS: Record<Provider, string> = {
  openai: 'gpt-4o',
  anthropic: 'claude-sonnet-4-6',
};

export interface Sample {
  text: string;
  label?: string;
  channel?: string;
}

export interface ExtractOptions {
  samples: Array<string | Sample>;
  /** The writer's name. The model is not asked to guess it. */
  name: string;
  provider?: Provider;
  model?: string;
  /** Defaults to OPENAI_API_KEY or ANTHROPIC_API_KEY. */
  apiKey?: string;
  /** How many samples to keep as examples in the result. Defaults to 3. */
  keepExamples?: number;
  fetch?: typeof fetch;
}

const MAX_SAMPLE_CHARS = 24_000;

export const EXTRACT_PROMPT = `You read samples of one person's writing and describe their voice so another writer can match it.

Return one JSON object with these keys, all optional except where the samples give you something:
- "summary": one sentence on who they seem to be and what they write about.
- "audience": who they write for.
- "tone": 3 to 6 single words or short phrases.
- "style": two or three sentences on sentence length, structure, openings, endings and formatting habits.
- "pillars": up to 5 objects {"label", "description"} for the themes they return to.
- "vocabulary": up to 15 words or phrases that are distinctly theirs. Skip generic words.
- "avoidWords": words a generic AI writer would use that they clearly never do. Up to 10.
- "dos": up to 6 short habits the samples show.
- "donts": up to 6 things the samples never do.

Describe only what the samples show. Do not praise the writing. Write the descriptions plainly, without hype words. Return JSON only.`;

const sampleOf = (sample: string | Sample): Sample => (typeof sample === 'string' ? {text: sample} : sample);

function samplesBlock(samples: Sample[]): string {
  let used = 0;
  const parts: string[] = [];
  for (const [index, sample] of samples.entries()) {
    const text = sample.text.trim();
    if (!text || used + text.length > MAX_SAMPLE_CHARS) continue;
    used += text.length;
    parts.push(`<sample n="${index + 1}"${sample.channel ? ` channel="${sample.channel}"` : ''}>\n${text}\n</sample>`);
  }
  return parts.join('\n\n');
}

/** Pulls the JSON object out of a reply that may be fenced or padded. */
export function readJsonReply(text: string): unknown {
  const fenced = /```(?:json)?\s*([\s\S]*?)```/i.exec(text);
  const body = (fenced?.[1] ?? text).trim();
  const start = body.indexOf('{');
  const end = body.lastIndexOf('}');
  if (start < 0 || end <= start) throw new Error('The model did not return a JSON object.');
  return JSON.parse(body.slice(start, end + 1));
}

async function complete(options: Required<Pick<ExtractOptions, 'provider' | 'model' | 'apiKey'>> & {
  user: string;
  fetch: typeof fetch;
}): Promise<string> {
  const {provider, model, apiKey, user} = options;
  if (provider === 'openai') {
    const res = await options.fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {'content-type': 'application/json', authorization: `Bearer ${apiKey}`},
      body: JSON.stringify({
        model,
        response_format: {type: 'json_object'},
        messages: [
          {role: 'system', content: EXTRACT_PROMPT},
          {role: 'user', content: user},
        ],
      }),
    });
    if (!res.ok) throw new Error(`OpenAI returned ${res.status}: ${(await res.text()).slice(0, 300)}`);
    const data = (await res.json()) as {choices?: Array<{message?: {content?: string}}>};
    return data.choices?.[0]?.message?.content || '';
  }
  const res = await options.fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {'content-type': 'application/json', 'x-api-key': apiKey, 'anthropic-version': '2023-06-01'},
    body: JSON.stringify({
      model,
      max_tokens: 2000,
      system: EXTRACT_PROMPT,
      messages: [{role: 'user', content: user}],
    }),
  });
  if (!res.ok) throw new Error(`Anthropic returned ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const data = (await res.json()) as {content?: Array<{type: string; text?: string}>};
  return (data.content || []).map((part) => part.text || '').join('');
}

/** Picks samples to keep as examples: the shorter ones first, since they show the voice in less space. */
function keepExamples(samples: Sample[], count: number): Example[] {
  return samples
    .filter((sample) => sample.text.trim() && sample.text.length <= LIMITS.exampleText)
    .sort((a, b) => a.text.length - b.text.length)
    .slice(0, count)
    .map((sample) => ({
      text: sample.text.trim(),
      ...(sample.label ? {label: sample.label} : {}),
      ...(sample.channel ? {channel: sample.channel} : {}),
    }));
}

/** Drafts a voice from samples of someone's writing, with their own model API key. Review the result before using it. */
export async function extractVoice(options: ExtractOptions): Promise<Voice> {
  const provider = options.provider ?? (process.env.ANTHROPIC_API_KEY && !process.env.OPENAI_API_KEY ? 'anthropic' : 'openai');
  const apiKey =
    options.apiKey ?? (provider === 'openai' ? process.env.OPENAI_API_KEY : process.env.ANTHROPIC_API_KEY) ?? '';
  if (!apiKey)
    throw new Error(
      `No API key. Set ${provider === 'openai' ? 'OPENAI_API_KEY' : 'ANTHROPIC_API_KEY'} or pass apiKey.`,
    );
  const samples = options.samples.map(sampleOf).filter((sample) => sample.text.trim());
  if (!samples.length) throw new Error('Give at least one sample of writing.');

  const reply = await complete({
    provider,
    model: options.model || DEFAULT_MODELS[provider],
    apiKey,
    user: `Writer: ${options.name}\n\n${samplesBlock(samples)}`,
    fetch: options.fetch ?? fetch,
  });

  const drafted = readJsonReply(reply) as Record<string, unknown>;
  const fields: Record<string, unknown> = {version: VOICE_VERSION, name: options.name};
  for (const key of ['summary', 'audience', 'tone', 'style', 'pillars', 'vocabulary', 'avoidWords', 'dos', 'donts'])
    if (drafted[key] !== undefined) fields[key] = drafted[key];
  fields.examples = keepExamples(samples, options.keepExamples ?? 3);

  const {voice, issues} = validateVoice(clamp(fields));
  if (!voice) throw new Error(`The drafted voice is not valid: ${issues.map((issue) => issue.message).join(' ')}`);
  return voice;
}

/** Models overshoot limits; trim lists and text so a good draft is not thrown away for being long. */
function clamp(fields: Record<string, unknown>): Record<string, unknown> {
  const out = {...fields};
  for (const [key, value] of Object.entries(out)) {
    if (typeof value === 'string' && key !== 'name') out[key] = value.slice(0, LIMITS.text);
    if (Array.isArray(value) && key !== 'examples') {
      const max = key === 'pillars' ? LIMITS.pillars : LIMITS.list;
      out[key] = value.slice(0, max).map((item) => {
        if (typeof item === 'string') return item.slice(0, LIMITS.item);
        if (item && typeof item === 'object' && key === 'pillars') {
          const pillar = item as {label?: unknown; description?: unknown};
          return {
            label: String(pillar.label ?? '').slice(0, 80),
            ...(pillar.description ? {description: String(pillar.description).slice(0, LIMITS.item)} : {}),
          };
        }
        return item;
      });
    }
  }
  return out;
}
