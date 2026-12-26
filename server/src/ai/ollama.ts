import { config } from '../config.js';
import {
  AnswerOptionsRequestSchema,
  AnswerOptionsResponseSchema,
  PersonalizationRequestSchema,
  PersonalizationResponseSchema,
  SuggestionsRequestSchema,
  SuggestionsResponseSchema,
  type AnswerOptionsRequest,
  type AnswerOptionsResponse,
  type AnswerOption,
  type PersonalizationRequest,
  type PersonalizationResponse,
  type SuggestionsRequest,
  type SuggestionsResponse,
} from './schema.js';

const SYSTEM_PROMPT = `You are an assistant helping a person who cannot speak communicate with their family using a tablet.

Your role is to make communication easier by suggesting simple clarification options and by ordering categories according to previous confirmed choices.

Use short, clear and compassionate language.

Never diagnose, interpret symptoms clinically, or provide medical advice.

Never assume what the person means.

Never turn a suggestion into a confirmed message.

Only use information explicitly selected by the person or supplied as previous confirmed interaction history.

If the person's intention is unclear, suggest simple clarification questions.

Never suggest that silence means no.

Never delay or replace communication with family or caregivers.

Return only responses matching the requested JSON schema.`;

interface OllamaChatResponse {
  message?: { content?: string };
}

async function fetchWithTimeout(url: string, init: RequestInit, timeoutMs: number): Promise<Response> {
  const controller = new AbortController();
  const t = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(t);
  }
}

function extractJson(text: string): unknown {
  // Ollama should return pure JSON when format is set, but be defensive.
  const trimmed = text.trim();
  try {
    return JSON.parse(trimmed);
  } catch {
    const start = trimmed.indexOf('{');
    const end = trimmed.lastIndexOf('}');
    if (start >= 0 && end > start) {
      return JSON.parse(trimmed.slice(start, end + 1));
    }
    throw new Error('Invalid JSON from model');
  }
}

export async function getOllamaStatus() {
  try {
    const res = await fetchWithTimeout(`${config.ollamaBaseUrl}/api/tags`, {}, config.ollamaTimeoutMs);
    if (!res.ok) {
      return { connected: false, model: config.ollamaModel, modelAvailable: false, baseUrl: config.ollamaBaseUrl, error: `HTTP ${res.status}` };
    }
    const data = await res.json() as { models?: { name?: string; model?: string }[] };
    const models = data.models || [];
    const modelAvailable = models.some((m) => m.name === config.ollamaModel || m.model === config.ollamaModel || m.name?.startsWith(config.ollamaModel));
    return { connected: true, model: config.ollamaModel, modelAvailable, baseUrl: config.ollamaBaseUrl, models: models.map((m) => m.name || m.model).filter(Boolean) };
  } catch (err) {
    return { connected: false, model: config.ollamaModel, modelAvailable: false, baseUrl: config.ollamaBaseUrl, error: err instanceof Error ? err.message : 'unreachable' };
  }
}

async function chatForJson(userPrompt: string, temperature = 0.2): Promise<unknown> {
  const res = await fetchWithTimeout(`${config.ollamaBaseUrl}/api/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: config.ollamaModel,
      stream: false,
      format: 'json',
      options: { temperature },
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'user', content: userPrompt },
      ],
    }),
  }, config.ollamaTimeoutMs);

  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`Ollama error ${res.status}: ${text.slice(0, 200)}`);
  }
  const data = await res.json() as OllamaChatResponse;
  const content = data.message?.content;
  if (!content) throw new Error('Empty model response');
  return extractJson(content);
}

export async function getSuggestions(input: SuggestionsRequest): Promise<SuggestionsResponse> {
  const parsed = SuggestionsRequestSchema.parse(input);
  const historyLines = (parsed.confirmedHistory || [])
    .map((h) => `${h.categoryLabel}: ${h.optionLabels.slice(0, 6).join(', ')}`)
    .join(' ; ');
  const categoryLines = (parsed.categoryOptions || [])
    .map((c) => `${c.categoryLabel}: ${c.optionLabels.slice(0, 8).join(', ')}`)
    .join(' ; ');
  const clarificationTask = parsed.clarificationMode
    ? `CLARIFICATION MODE: The person selected "Something else".
 Suggest up to 4 short, concrete options that could help them point to what they need.
 Ground suggestions in (1) their previously CONFIRMED choices and (2) the options available in OTHER categories.
 Never assume which one they mean now; these are only possibilities for the person to choose or reject.`
    : `Task: suggest up to 3 simple follow-up questions OR answer options to help the person clarify.`;

  const prompt = `${clarificationTask}
Language: ${parsed.lang} (all labels and reasons must be in this language).
Category: ${parsed.categoryLabel} (${parsed.categoryId})
Current prompt shown: ${parsed.currentPrompt}
Already selected (confirmed choices): ${parsed.selectedLabels.join(' | ') || 'none'}
Available on-screen options: ${parsed.availableOptionLabels.join(' | ')}
Recent confirmed messages (context only, may be empty): ${(parsed.recentConfirmedMessages || []).join(' | ') || 'none'}
Confirmed previous choices (context only): ${historyLines || 'none'}
Other categories and their options (context only): ${categoryLines || 'none'}

Rules:
- Suggestions are optional helpers, not confirmed messages and not medical advice.
- Do NOT repeat available on-screen options.
- Do NOT assume a diagnosis, cause, or current need.
- Keep each label short (max ~8 words).

Return JSON only with this schema:
{"suggestions":[{"label":"string","kind":"followup|option|phrase","reason":"short reason"}]}`;

  const raw = await chatForJson(prompt);
  return SuggestionsResponseSchema.parse(raw);
}

const FALLBACK_REASONS: Record<'en' | 'nl' | 'sv', { history: string; other: string; family: string; familyLabel: string }> = {
  en: {
    history: 'Chosen before',
    other: 'From other categories',
    family: 'Ask your family to come',
    familyLabel: 'Please come see me',
  },
  nl: {
    history: 'Eerder gekozen',
    other: 'Uit andere categorieën',
    family: 'Vraag uw familie om te komen',
    familyLabel: 'Kom alstublieft even bij me',
  },
  sv: {
    history: 'Valt tidigare',
    other: 'Från andra kategorier',
    family: 'Be din familj komma',
    familyLabel: 'Snälla kom till mig',
  },
};

export function fallbackSuggestions(input: SuggestionsRequest): SuggestionsResponse {
  const parsed = SuggestionsRequestSchema.parse(input);
  const reasons = FALLBACK_REASONS[parsed.lang];
  const seen = new Set(parsed.availableOptionLabels.map((s) => s.toLowerCase()));
  const suggestions: SuggestionsResponse['suggestions'] = [];

  for (const h of parsed.confirmedHistory || []) {
    for (const label of h.optionLabels) {
      if (suggestions.length >= 3) break;
      if (seen.has(label.toLowerCase())) continue;
      seen.add(label.toLowerCase());
      suggestions.push({ label, kind: 'option', reason: reasons.history });
    }
    if (suggestions.length >= 3) break;
  }
  for (const c of parsed.categoryOptions || []) {
    for (const label of c.optionLabels) {
      if (suggestions.length >= 5) break;
      if (seen.has(label.toLowerCase())) continue;
      seen.add(label.toLowerCase());
      suggestions.push({ label, kind: 'option', reason: reasons.other });
    }
    if (suggestions.length >= 5) break;
  }
  if (suggestions.length < 3) {
    if (!seen.has(reasons.familyLabel.toLowerCase())) {
      suggestions.push({ label: reasons.familyLabel, kind: 'followup', reason: reasons.family });
    }
  }
  return { suggestions: suggestions.slice(0, 6) };
}

export async function getPersonalization(input: PersonalizationRequest): Promise<PersonalizationResponse> {
  const parsed = PersonalizationRequestSchema.parse(input);
  const counts: Record<string, number> = {};
  for (const h of parsed.history) counts[h.categoryId] = (counts[h.categoryId] || 0) + 1;
  const summary = parsed.categoryIds.map((id) => `${id}:${counts[id] || 0}`).join(', ');

  const prompt = `Task: personalize the ORDER of communication categories based on CONFIRMED interaction history.
Language for rationale: ${parsed.lang}.
Categories (valid ids): ${parsed.categoryIds.join(', ')}
Confirmed selection counts by category: ${summary}

Rules:
- Use ONLY the confirmed history counts. Do NOT infer the person's current need.
- Return ALL category ids exactly once in orderedCategoryIds.
- Put more frequently used categories earlier; keep ties in original order.
- rationale must be one short sentence, compassionate and neutral.
- No medical advice.

Return JSON only with this schema:
{"orderedCategoryIds":["...all ids..."],"highlightedOptionIds":[],"rationale":"string"}`;

  const raw = await chatForJson(prompt);
  const result = PersonalizationResponseSchema.parse(raw);
  // Safety/consistency: ensure it's a permutation of provided ids.
  const set = new Set(result.orderedCategoryIds);
  const valid = result.orderedCategoryIds.length === parsed.categoryIds.length && parsed.categoryIds.every((id) => set.has(id));
  if (!valid) {
    // Deterministic fallback ordering
    const ordered = [...parsed.categoryIds].sort((a, b) => (counts[b] || 0) - (counts[a] || 0) || parsed.categoryIds.indexOf(a) - parsed.categoryIds.indexOf(b));
    return { orderedCategoryIds: ordered, highlightedOptionIds: [], rationale: langRationale(parsed.lang) };
  }
  return result;
}

function langRationale(lang: 'en' | 'nl' | 'sv'): string {
  if (lang === 'nl') return 'Volgorde gebaseerd op eerder bevestigde keuzes.';
  if (lang === 'sv') return 'Ordningen baseras på tidigare bekräftade val.';
  return 'Order based on previously confirmed choices.';
}

// Exported for tests/fallback use
export function fallbackPersonalization(input: PersonalizationRequest): PersonalizationResponse {
  const parsed = PersonalizationRequestSchema.parse(input);
  const counts: Record<string, number> = {};
  for (const h of parsed.history) counts[h.categoryId] = (counts[h.categoryId] || 0) + 1;
  const ordered = [...parsed.categoryIds].sort((a, b) => (counts[b] || 0) - (counts[a] || 0) || parsed.categoryIds.indexOf(a) - parsed.categoryIds.indexOf(b));
  return { orderedCategoryIds: ordered, highlightedOptionIds: [], rationale: langRationale(parsed.lang) };
}

const ANSWER_REASONS: Record<'en' | 'nl' | 'sv', string> = {
  en: 'Answer possibility',
  nl: 'Antwoordmogelijkheid',
  sv: 'Svarsalternativ',
};

export async function getAnswerOptions(input: AnswerOptionsRequest): Promise<AnswerOptionsResponse> {
  const parsed = AnswerOptionsRequestSchema.parse(input);
  const languageNames: Record<AnswerOptionsRequest['lang'], string> = {
    en: 'English',
    nl: 'Dutch',
    sv: 'Swedish',
  };
  const languageName = languageNames[parsed.lang];
  const otherLanguages = Object.values(languageNames).filter((name) => name !== languageName);
  const historyLines = (parsed.confirmedHistory || [])
    .map((h) => `${h.categoryLabel}: ${h.optionLabels.slice(0, 6).join(', ')}`)
    .join(' ; ');
  const categoryLines = (parsed.categoryOptions || [])
    .map((c) => `${c.categoryLabel}: ${c.optionLabels.slice(0, 8).join(', ')}`)
    .join(' ; ');
  const previousAnswerLines = (parsed.previousAnswerSets || [])
    .map((set, index) => `Set ${index + 1}: ${set.join(' | ')}`)
    .join('\n');

  const prompt = `Task: A family member asked a spoken question to a person who cannot speak. Generate exactly three short answer possibilities for the person to choose from.
Question: ${parsed.question}
Selected response language: ${languageName} (locale ${parsed.lang}).
The three answer intents to cover are: affirmative (${parsed.fixedOptions[0]}), negative (${parsed.fixedOptions[1]}), and uncertain (${parsed.fixedOptions[2]}). Word these naturally for this question while preserving each intent.
Previously generated answer sets (do not repeat these): ${previousAnswerLines || 'none'}
Previously CONFIRMED choices (context only): ${historyLines || 'none'}
Available categories and options (context only): ${categoryLines || 'none'}
Your own custom buttons (context only): ${(parsed.customLabels || []).join(' | ') || 'none'}

Rules:
- Return exactly three short, concrete answers: one affirmative, one negative, and one uncertain.
- Put the complete, natural response the person could send in each option's label; do not use only a generic "yes", "no", or "not sure" label.
- Put the actual response in the label, not only in the optional reason. Omit reason unless it adds useful context.
- Ground answers in the question, previously confirmed choices, and available/custom options when relevant.
- Never assume what the person means or answer on their behalf; these are only possibilities for them to choose.
- Never provide medical advice, diagnosis, or clinical interpretation.
- Keep each label short (max ~8 words).
- Write every label and reason only in ${languageName}; do not answer in ${otherLanguages.join(' or ')} or any other language.
- Translate useful context into ${languageName}; do not copy words from the question or context in another language unless they are proper names.
- Check that every label and reason is in ${languageName} before returning the response.
- When previous answer sets are listed, make this set meaningfully different; do not reuse or lightly rephrase any prior answer label.

Return JSON only with exactly one option for each intent, using this schema:
{"options":[{"label":"complete answer in the selected language","intent":"affirmative|negative|uncertain"}]}`;

  const raw = await chatForJson(prompt, parsed.previousAnswerSets?.length ? 0.7 : 0.2);
  const ai = AnswerOptionsResponseSchema.parse(raw);
  return { options: ai.options.map((option) => ({ ...option, source: 'ai' as const })) };
}

export function fallbackAnswerOptions(input: AnswerOptionsRequest): AnswerOptionsResponse {
  const parsed = AnswerOptionsRequestSchema.parse(input);
  const intents: AnswerOption['intent'][] = ['affirmative', 'negative', 'uncertain'];
  const options: AnswerOption[] = parsed.fixedOptions.map((label, index) => ({
    label,
    reason: ANSWER_REASONS[parsed.lang],
    source: 'fixed',
    intent: intents[index],
  }));
  return { options };
}
