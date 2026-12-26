import { afterEach, describe, it, expect, vi } from 'vitest';
import { transcribeAudio } from '../ai/stt.js';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('local STT client', () => {
  it('posts audio to the local transcription endpoint with the selected language', async () => {
    const fetchMock = vi.fn(async (_url: string, init: RequestInit) => {
      const form = init.body as FormData;
      expect(form.get('language')).toBe('nl');
      expect(form.get('response_format')).toBe('json');
      expect(form.get('file')).toBeTruthy();
      return new Response(JSON.stringify({ text: ' Wil je water? ' }), { status: 200 });
    });
    vi.stubGlobal('fetch', fetchMock);

    const res = await transcribeAudio(Buffer.from('audio-bytes'), 'audio/webm;codecs=opus', 'nl');
    expect(res.text).toContain('water');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(String(fetchMock.mock.calls[0][0])).toContain('/audio/transcriptions');
  });

  it('throws on non-ok local STT responses', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('not ready', { status: 503 })));
    await expect(transcribeAudio(Buffer.from('audio'), 'audio/webm', 'en')).rejects.toThrow('503');
  });

  it('throws on invalid transcription payloads', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ nope: true }), { status: 200 })));
    await expect(transcribeAudio(Buffer.from('audio'), 'audio/webm', 'en')).rejects.toThrow();
  });
});
