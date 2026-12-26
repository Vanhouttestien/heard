import type { CategoryId, Option } from '../types';

export interface CustomOption {
  id: string;
  categoryId: CategoryId;
  label: string;
  message: string;
}

export interface CustomState {
  hiddenCategoryIds: CategoryId[];
  options: CustomOption[];
}

const KEY = 'heard.custom.v1';

export function loadCustom(): CustomState {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return { hiddenCategoryIds: [], options: [] };
    const parsed = JSON.parse(raw) as CustomState;
    return {
      hiddenCategoryIds: Array.isArray(parsed.hiddenCategoryIds) ? parsed.hiddenCategoryIds : [],
      options: Array.isArray(parsed.options) ? parsed.options : [],
    };
  } catch {
    return { hiddenCategoryIds: [], options: [] };
  }
}

export function saveCustom(state: CustomState) {
  localStorage.setItem(KEY, JSON.stringify(state));
}

export function clearCustom() {
  localStorage.removeItem(KEY);
}

export function toEngineOption(option: CustomOption): Option {
  return {
    id: option.id,
    label: { en: option.label, nl: option.label, sv: option.label },
    compose: { en: option.message, nl: option.message, sv: option.message },
  };
}
