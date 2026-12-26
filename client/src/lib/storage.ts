import { clearCustom } from './custom';
import type { InteractionStats, Lang, MessageRecord } from '../types';

const KEYS = {
  messages: 'heard.messages.v1',
  stats: 'heard.stats.v1',
  lang: 'heard.lang.v1',
  textScale: 'heard.textScale.v1',
  categoryOrder: 'heard.categoryOrder.v1',
  speech: 'heard.speech.v1',
  buttons: 'heard.buttons.v1',
  tapLockout: 'heard.tapLockout.v1',
  holdToSelect: 'heard.holdToSelect.v1',
};

function safeParse<T>(raw: string | null, fallback: T): T {
  if (!raw) return fallback;
  try { return JSON.parse(raw) as T; } catch { return fallback; }
}

export function loadMessages(): MessageRecord[] {
  return safeParse<MessageRecord[]>(localStorage.getItem(KEYS.messages), []);
}

export function saveMessages(messages: MessageRecord[]) {
  localStorage.setItem(KEYS.messages, JSON.stringify(messages.slice(-200)));
}

export function loadStats(): InteractionStats {
  return safeParse<InteractionStats>(localStorage.getItem(KEYS.stats), {
    categoryCounts: {},
    optionCounts: {},
    lastUsed: {},
  });
}

export function saveStats(stats: InteractionStats) {
  localStorage.setItem(KEYS.stats, JSON.stringify(stats));
}

export function recordConfirmed(message: MessageRecord): { messages: MessageRecord[]; stats: InteractionStats } {
  const messages = [...loadMessages(), message];
  const stats = loadStats();
  stats.categoryCounts[message.categoryId] = (stats.categoryCounts[message.categoryId] || 0) + 1;
  stats.lastUsed[message.categoryId] = message.createdAt;
  for (const sel of message.selections) {
    const k = `${message.categoryId}:${sel.optionId}`;
    stats.optionCounts[k] = (stats.optionCounts[k] || 0) + 1;
  }
  saveMessages(messages);
  saveStats(stats);
  return { messages, stats };
}

export function loadLang(): Lang {
  const v = localStorage.getItem(KEYS.lang);
  return v === 'nl' || v === 'sv' || v === 'en' ? v : 'en';
}
export function saveLang(lang: Lang) { localStorage.setItem(KEYS.lang, lang); }

export function loadTextScale(): number {
  const n = Number(localStorage.getItem(KEYS.textScale));
  return n >= 1 && n <= 1.6 ? n : 1.15;
}
export function saveTextScale(v: number) { localStorage.setItem(KEYS.textScale, String(v)); }

export function loadTapLockoutMs(): number {
  const raw = localStorage.getItem(KEYS.tapLockout);
  if (raw === null) return 1000;
  const value = Number(raw);
  return Number.isFinite(value) && value >= 0 && value <= 3000 ? value : 1000;
}
export function saveTapLockoutMs(value: number) {
  localStorage.setItem(KEYS.tapLockout, String(Math.min(3000, Math.max(0, value))));
}

export function loadHoldToSelect(): boolean {
  return localStorage.getItem(KEYS.holdToSelect) === 'true';
}
export function saveHoldToSelect(value: boolean) {
  localStorage.setItem(KEYS.holdToSelect, String(value));
}

export function loadSpeech(): boolean {
  const v = localStorage.getItem(KEYS.speech);
  return v === null ? true : v === 'true';
}
export function saveSpeech(v: boolean) { localStorage.setItem(KEYS.speech, String(v)); }

export function loadCategoryOrder(): string[] | null {
  return safeParse<string[] | null>(localStorage.getItem(KEYS.categoryOrder), null);
}
export function saveCategoryOrder(ids: string[]) { localStorage.setItem(KEYS.categoryOrder, JSON.stringify(ids)); }

export function resetDemo() {
  Object.values(KEYS).forEach((k) => localStorage.removeItem(k));
  clearCustom();
}
