import type { AnswerOption, Lang, Suggestion } from '../types';

export interface StatusResponse {
  connected: boolean;
  model: string;
  modelAvailable: boolean;
  baseUrl?: string;
  models?: string[];
  error?: string;
}

export async function fetchStatus(): Promise<StatusResponse> {
  const res = await fetch('/api/ai/status');
  if (!res.ok) throw new Error('status failed');
  return res.json();
}

export interface SuggestionResponse {
  suggestions: Suggestion[];
  source: 'ollama' | 'fallback';
  unavailable?: boolean;
}

export async function fetchSuggestions(payload: {
  lang: Lang;
  categoryId: string;
  categoryLabel: string;
  currentPrompt: string;
  selectedLabels: string[];
  availableOptionLabels: string[];
  recentConfirmedMessages?: string[];
  clarificationMode?: boolean;
  confirmedHistory?: { categoryLabel: string; optionLabels: string[] }[];
  categoryOptions?: { categoryId: string; categoryLabel: string; optionLabels: string[] }[];
}): Promise<SuggestionResponse> {
  const res = await fetch('/api/ai/suggestions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) return { suggestions: [], source: 'fallback', unavailable: true };
  return res.json();
}

export interface PersonalizationResponse {
  orderedCategoryIds: string[];
  highlightedOptionIds: string[];
  rationale: string;
  source: 'ollama' | 'fallback';
  unavailable?: boolean;
}

export async function fetchPersonalization(payload: {
  lang: Lang;
  categoryIds: string[];
  history: { categoryId: string; optionIds: string[]; confirmed: true }[];
}): Promise<PersonalizationResponse> {
  const res = await fetch('/api/ai/personalization', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error('personalization failed');
  return res.json();
}

export interface TranscribeResponse {
  text: string;
  source?: 'local-stt';
  available?: boolean;
  reason?: string;
}

export async function fetchTranscribe(blob: Blob, lang: Lang): Promise<TranscribeResponse> {
  const res = await fetch(`/api/ai/transcribe?lang=${lang}`, {
    method: 'POST',
    headers: { 'Content-Type': blob.type || 'audio/webm' },
    body: blob,
  });
  if (!res.ok) return { text: '', available: false, reason: 'request_failed' };
  return res.json();
}

export interface AnswerOptionsResponse {
  options: AnswerOption[];
  source: 'ollama' | 'fallback';
  unavailable?: boolean;
  reason?: string;
}

export async function fetchAnswerOptions(payload: {
  lang: Lang;
  question: string;
  fixedOptions: string[];
  confirmedHistory?: { categoryLabel: string; optionLabels: string[] }[];
  categoryOptions?: { categoryId: string; categoryLabel: string; optionLabels: string[] }[];
  customLabels?: string[];
  previousAnswerSets?: string[][];
}): Promise<AnswerOptionsResponse> {
  const res = await fetch('/api/ai/answer-options', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) return { options: [], source: 'fallback', unavailable: true };
  return res.json();
}
