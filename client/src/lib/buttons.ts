import { DEFAULT_BUTTONS } from '../data/flows';
import type { CaregiverButton, CategoryId, Lang, StandardButtonOverrides } from '../types';
import { loadCustom, type CustomState, type CustomOption } from './custom';

const KEY = 'heard.buttons.v1';
const ACTIONS = new Set(['menu', 'category', 'option', 'question', 'other', 'message']);

function cloneDefaults(): CaregiverButton[] {
  return DEFAULT_BUTTONS.map((button) => ({ ...button, label: { ...button.label }, message: button.message && { ...button.message } }));
}

function applyLegacyOverrides(button: CaregiverButton, key: string, legacy: CustomState): CaregiverButton {
  const overrides = legacy.standardOverrides[key];
  if (!overrides) return button;
  const label = { ...button.label };
  const message = { ...(button.message ?? button.label) };
  for (const lang of ['en', 'nl', 'sv'] as const) {
    if (overrides[lang]?.label) label[lang] = overrides[lang].label;
    if (overrides[lang]?.message) message[lang] = overrides[lang].message;
  }
  return { ...button, label, message: button.message ? message : undefined };
}

export function migrateLegacyButtons(legacy: CustomState): CaregiverButton[] {
  const buttons = cloneDefaults().map((button) => {
    if (button.action === 'category' && button.categoryId) {
      const updated = applyLegacyOverrides(button, `category:${button.categoryId}`, legacy);
      return legacy.hiddenCategoryIds.includes(button.categoryId) ? { ...updated, hidden: true } : updated;
    }
    if (button.action === 'option' && button.categoryId && button.optionId) {
      const key = `${button.categoryId}:${button.optionId}`;
      const updated = applyLegacyOverrides(button, key, legacy);
      return legacy.hiddenOptionIds.includes(key) ? { ...updated, hidden: true } : updated;
    }
    return button;
  });
  const additions = legacy.options.map((option) => ({
    id: `option:${option.categoryId}:${option.id}`,
    parentId: `category:${option.categoryId}`,
    action: 'option' as const,
    label: { en: option.label, nl: option.label, sv: option.label },
    message: { en: option.message, nl: option.message, sv: option.message },
    categoryId: option.categoryId,
    optionId: option.id,
    builtIn: false,
    hidden: false,
  }));
  return [...buttons, ...additions];
}

function isCaregiverButton(value: unknown): value is CaregiverButton {
  if (!value || typeof value !== 'object') return false;
  const button = value as Partial<CaregiverButton>;
  const label = button.label as Partial<Record<Lang, unknown>> | undefined;
  const message = button.message as Partial<Record<Lang, unknown>> | undefined;
  return typeof button.id === 'string' &&
    (typeof button.parentId === 'string' || button.parentId === null) &&
    typeof button.action === 'string' && ACTIONS.has(button.action) &&
    !!label && ['en', 'nl', 'sv'].every((lang) => typeof label[lang as Lang] === 'string') &&
    (!message || ['en', 'nl', 'sv'].every((lang) => typeof message[lang as Lang] === 'string')) &&
    typeof button.builtIn === 'boolean' && typeof button.hidden === 'boolean';
}

function mergeSeededButtons(saved: CaregiverButton[]): CaregiverButton[] {
  const unique = saved.filter((button, index) => saved.findIndex((other) => other.id === button.id) === index);
  const present = new Set(unique.map((button) => button.id));
  const missing = cloneDefaults().filter((button) => !present.has(button.id));
  return [...unique, ...missing];
}

export function loadButtons(): CaregiverButton[] {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const parsed: unknown = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.every(isCaregiverButton)) return mergeSeededButtons(parsed);
    }
  } catch {
    // A damaged button settings value is replaced by migrated defaults below.
  }
  const migrated = migrateLegacyButtons(loadCustom());
  saveButtons(migrated);
  return migrated;
}

export function saveButtons(buttons: CaregiverButton[]) {
  localStorage.setItem(KEY, JSON.stringify(buttons));
}

export function childrenOf(buttons: CaregiverButton[], parentId: string | null, includeHidden = false): CaregiverButton[] {
  return buttons.filter((button) => button.parentId === parentId && (includeHidden || !button.hidden));
}

export function moveButton(buttons: CaregiverButton[], buttonId: string, direction: -1 | 1): CaregiverButton[] {
  const index = buttons.findIndex((button) => button.id === buttonId);
  if (index < 0) return buttons;
  const button = buttons[index];
  const siblings = buttons
    .map((candidate, candidateIndex) => ({ candidate, candidateIndex }))
    .filter(({ candidate }) => candidate.parentId === button.parentId);
  const siblingIndex = siblings.findIndex(({ candidate }) => candidate.id === buttonId);
  const target = siblings[siblingIndex + direction];
  if (!target) return buttons;
  const next = [...buttons];
  [next[index], next[target.candidateIndex]] = [next[target.candidateIndex], next[index]];
  return next;
}

export function toCustomState(buttons: CaregiverButton[]): CustomState {
  const hiddenCategoryIds = buttons
    .filter((button) => button.action === 'category' && button.hidden && button.categoryId)
    .map((button) => button.categoryId as CategoryId);
  const hiddenOptionIds = buttons.filter((button) => button.action === 'option' && button.hidden)
    .map((button) => `${button.categoryId}:${button.optionId}`);
  const options: CustomOption[] = buttons
    .filter((button) => button.action === 'option' && !button.builtIn && button.categoryId && button.optionId)
    .map((button) => ({
      id: button.optionId!,
      categoryId: button.categoryId!,
      label: button.label.en,
      message: button.message?.en ?? button.label.en,
    }));
  const standardOverrides: StandardButtonOverrides = {};
  for (const button of buttons) {
    if (button.action === 'category' && button.categoryId) {
      standardOverrides[`category:${button.categoryId}`] = localizedOverrides(button);
    }
    if (button.action === 'option' && button.categoryId && button.optionId) {
      standardOverrides[`${button.categoryId}:${button.optionId}`] = localizedOverrides(button);
    }
  }
  return { hiddenCategoryIds, hiddenOptionIds, options, standardOverrides };
}

function localizedOverrides(button: CaregiverButton) {
  const result: Partial<Record<Lang, { label?: string; message?: string }>> = {};
  for (const lang of ['en', 'nl', 'sv'] as const) {
    result[lang] = { label: button.label[lang], message: button.message?.[lang] };
  }
  return result;
}

