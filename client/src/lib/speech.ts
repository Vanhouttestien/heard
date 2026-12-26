import type { Lang } from '../types';

const LANG_TAG: Record<Lang, string> = { en: 'en-US', nl: 'nl-NL', sv: 'sv-SE' };
const LANG_PREFIX: Record<Lang, string> = { en: 'en', nl: 'nl', sv: 'sv' };

export function isTtsSupported(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined';
}

export function hasVoiceForLang(lang: Lang): boolean {
  if (!isTtsSupported()) return false;
  return window.speechSynthesis.getVoices().some((v) => v.lang.toLowerCase().startsWith(LANG_PREFIX[lang]));
}

export function cancelSpeech() {
  if (isTtsSupported()) window.speechSynthesis.cancel();
}

export function speak(text: string, lang: Lang): boolean {
  if (!isTtsSupported() || !text.trim()) return false;
  cancelSpeech();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = LANG_TAG[lang];
  utterance.rate = 0.9;
  utterance.volume = 1;
  const voice = window.speechSynthesis.getVoices().find((v) => v.lang.toLowerCase().startsWith(LANG_PREFIX[lang]));
  if (voice) utterance.voice = voice;
  window.speechSynthesis.speak(utterance);
  return true;
}

export function isMicAvailable(): { ok: boolean; reason?: 'insecure' | 'unsupported' } {
  if (typeof window === 'undefined') return { ok: false, reason: 'unsupported' };
  if (!window.isSecureContext) return { ok: false, reason: 'insecure' };
  if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') return { ok: false, reason: 'unsupported' };
  return { ok: true };
}

const MIME_CANDIDATES = [
  'audio/webm;codecs=opus',
  'audio/webm',
  'audio/mp4',
  'audio/ogg;codecs=opus',
  'audio/wav',
];

export function pickRecorderMimeType(): string | undefined {
  if (typeof MediaRecorder === 'undefined') return undefined;
  return MIME_CANDIDATES.find((mime) => {
    try { return MediaRecorder.isTypeSupported(mime); } catch { return false; }
  });
}

export interface AudioRecorder {
  stop: () => Promise<Blob>;
  cancel: () => void;
}

export async function startRecording(onAutoStop?: () => void, maxMs = 15000): Promise<AudioRecorder> {
  const check = isMicAvailable();
  if (!check.ok) throw new Error(check.reason);
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  const mimeType = pickRecorderMimeType();
  const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
  const chunks: BlobPart[] = [];
  let timer: ReturnType<typeof setTimeout> | undefined;

  const cleanup = () => {
    if (timer) clearTimeout(timer);
    stream.getTracks().forEach((track) => track.stop());
  };

  let resolveStop!: (blob: Blob) => void;
  const stopped = new Promise<Blob>((resolve) => { resolveStop = resolve; });

  recorder.ondataavailable = (event) => {
    if (event.data.size > 0) chunks.push(event.data);
  };
  recorder.onerror = () => {
    cleanup();
    resolveStop(new Blob(chunks, { type: recorder.mimeType || mimeType || 'audio/webm' }));
  };
  recorder.onstop = () => {
    cleanup();
    resolveStop(new Blob(chunks, { type: recorder.mimeType || mimeType || 'audio/webm' }));
  };

  recorder.start();
  if (maxMs > 0) {
    timer = setTimeout(() => {
      if (recorder.state === 'recording') {
        recorder.stop();
        onAutoStop?.();
      }
    }, maxMs);
  }

  return {
    stop: async () => {
      if (recorder.state === 'recording') recorder.stop();
      return stopped;
    },
    cancel: () => {
      if (recorder.state === 'recording') recorder.stop();
      else cleanup();
    },
  };
}
