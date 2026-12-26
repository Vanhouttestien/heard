import { afterEach, describe, it, expect, vi } from 'vitest';
import { cancelSpeech, hasVoiceForLang, isMicAvailable, isTtsSupported, pickRecorderMimeType, speak } from './speech';

afterEach(() => {
  vi.unstubAllGlobals();
});

function stubBrowserVoices() {
  const cancel = vi.fn();
  const speakMock = vi.fn();
  const voices = [
    { lang: 'en-US', name: 'English Voice' },
    { lang: 'nl-NL', name: 'Dutch Voice' },
  ];
  class Utterance {
    text: string;
    lang = '';
    rate = 1;
    volume = 1;
    voice: { lang: string; name: string } | null = null;
    constructor(text: string) { this.text = text; }
  }
  vi.stubGlobal('SpeechSynthesisUtterance', Utterance);
  vi.stubGlobal('window', {
    isSecureContext: true,
    speechSynthesis: { getVoices: () => voices, cancel, speak: speakMock },
  });
  return { cancel, speakMock, voices };
}

describe('speech helpers', () => {
  it('speaks confirmed text with the matching language voice', () => {
    const { cancel, speakMock, voices } = stubBrowserVoices();
    expect(isTtsSupported()).toBe(true);
    expect(hasVoiceForLang('nl')).toBe(true);
    expect(speak('Ik wil water.', 'nl')).toBe(true);
    expect(cancel).toHaveBeenCalledTimes(1);
    expect(speakMock).toHaveBeenCalledTimes(1);
    const utterance = speakMock.mock.calls[0][0];
    expect(utterance.text).toBe('Ik wil water.');
    expect(utterance.lang).toBe('nl-NL');
    expect(utterance.rate).toBe(0.9);
    expect(utterance.voice).toBe(voices[1]);
    cancelSpeech();
    expect(cancel).toHaveBeenCalledTimes(2);
  });

  it('reports missing speech synthesis without throwing', () => {
    vi.stubGlobal('window', { isSecureContext: true });
    expect(isTtsSupported()).toBe(false);
    expect(speak('Hello', 'en')).toBe(false);
    expect(cancelSpeech()).toBeUndefined();
  });

  it('requires a secure context and MediaRecorder for microphone capture', () => {
    class FakeMediaRecorder {
      static isTypeSupported(mime: string) { return mime === 'audio/webm;codecs=opus'; }
    }
    vi.stubGlobal('MediaRecorder', FakeMediaRecorder);
    vi.stubGlobal('navigator', { mediaDevices: { getUserMedia: vi.fn() } });
    vi.stubGlobal('window', { isSecureContext: false });
    expect(isMicAvailable()).toEqual({ ok: false, reason: 'insecure' });

    vi.stubGlobal('window', { isSecureContext: true });
    expect(isMicAvailable()).toEqual({ ok: true });
    expect(pickRecorderMimeType()).toBe('audio/webm;codecs=opus');
  });
});
