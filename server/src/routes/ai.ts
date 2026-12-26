import express, { Router } from 'express';
import { getOllamaStatus, getPersonalization, getSuggestions, getAnswerOptions, fallbackAnswerOptions, fallbackPersonalization, fallbackSuggestions } from '../ai/ollama.js';
import { transcribeAudio } from '../ai/stt.js';
import { AnswerOptionsRequestSchema, PersonalizationRequestSchema, SuggestionsRequestSchema } from '../ai/schema.js';

export const aiRouter = Router();

aiRouter.get('/status', async (_req, res) => {
  const status = await getOllamaStatus();
  res.json(status);
});

aiRouter.post('/suggestions', async (req, res) => {
  const parsed = SuggestionsRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'invalid_request', details: parsed.error.flatten() });
  }
  try {
    const data = await getSuggestions(parsed.data);
    return res.json({ ...data, source: 'ollama' });
  } catch (err) {
    // Graceful fallback: suggestions grounded in confirmed history and other categories, never blocking UI.
    return res.status(200).json({
      ...fallbackSuggestions(parsed.data),
      source: 'fallback',
      unavailable: true,
      reason: err instanceof Error ? err.message : 'ai_unavailable',
    });
  }
});

aiRouter.post('/personalization', async (req, res) => {
  const parsed = PersonalizationRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'invalid_request', details: parsed.error.flatten() });
  }
  try {
    const data = await getPersonalization(parsed.data);
    return res.json({ ...data, source: 'ollama' });
  } catch (err) {
    // Deterministic local fallback (still based only on confirmed history).
    const data = fallbackPersonalization(parsed.data);
    return res.status(200).json({
      ...data,
      source: 'fallback',
      unavailable: true,
      reason: err instanceof Error ? err.message : 'ai_unavailable',
    });
  }
});

aiRouter.post('/transcribe', express.raw({
  type: ['audio/webm', 'audio/mp4', 'audio/wav', 'audio/wave', 'audio/x-wav', 'audio/ogg', 'audio/mpeg', 'application/octet-stream'],
  limit: '6mb',
}), async (req, res) => {
  const lang = req.query.lang === 'nl' || req.query.lang === 'sv' ? req.query.lang : 'en';
  const audio = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
  if (audio.length === 0) {
    return res.status(400).json({ error: 'missing_audio' });
  }
  try {
    const data = await transcribeAudio(audio, req.headers['content-type'] || 'audio/webm', lang);
    const text = data.text.trim().slice(0, 300);
    if (!text) throw new Error('empty_transcript');
    return res.json({ text, source: 'local-stt' });
  } catch (err) {
    return res.status(200).json({
      text: '',
      available: false,
      reason: err instanceof Error ? err.message : 'stt_unavailable',
    });
  }
});

aiRouter.post('/answer-options', async (req, res) => {
  const parsed = AnswerOptionsRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'invalid_request', details: parsed.error.flatten() });
  }
  try {
    const data = await getAnswerOptions(parsed.data);
    return res.json({ ...data, source: 'ollama' });
  } catch (err) {
    return res.status(200).json({
      ...fallbackAnswerOptions(parsed.data),
      source: 'fallback',
      unavailable: true,
      reason: err instanceof Error ? err.message : 'ai_unavailable',
    });
  }
});

// Simple schema echo for docs/tools sanity (not required, but handy)
aiRouter.get('/schema', (_req, res) => {
  res.json({
    suggestions: 'See docs/ai-schema.md',
  });
});
