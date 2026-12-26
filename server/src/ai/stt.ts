import { config } from '../config.js';
import { TranscribeResponseSchema, type TranscribeResponse } from './schema.js';

type Lang = 'en' | 'nl' | 'sv';

const EXTENSIONS: Record<string, string> = {
  'audio/webm': 'webm',
  'audio/mp4': 'm4a',
  'audio/wav': 'wav',
  'audio/wave': 'wav',
  'audio/x-wav': 'wav',
  'audio/ogg': 'ogg',
  'audio/mpeg': 'mp3',
};

async function fetchWithTimeout(url: string, init: RequestInit, timeoutMs: number): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

export async function transcribeAudio(audio: Buffer, contentType: string, lang: Lang): Promise<TranscribeResponse> {
  const mime = (contentType.split(';')[0] || 'audio/webm').trim().toLowerCase();
  const extension = EXTENSIONS[mime] || 'webm';
  const form = new FormData();
  form.append('file', new Blob([new Uint8Array(audio)], { type: mime }), `question.${extension}`);
  form.append('model', config.sttModel);
  form.append('language', lang);
  form.append('response_format', 'json');
  form.append('temperature', '0');

  const res = await fetchWithTimeout(`${config.sttBaseUrl}/audio/transcriptions`, {
    method: 'POST',
    body: form,
  }, config.sttTimeoutMs);

  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`Local STT error ${res.status}: ${text.slice(0, 160)}`);
  }
  const raw = await res.json();
  return TranscribeResponseSchema.parse(raw);
}
