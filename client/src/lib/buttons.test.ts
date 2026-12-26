import { afterEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_BUTTONS } from '../data/flows';
import { loadButtons, migrateLegacyButtons, moveButton, toCustomState } from './buttons';

afterEach(() => vi.unstubAllGlobals());

describe('editable button data', () => {
  it('seeds the two home choices and includes editable special actions and flow options', () => {
    const roots = DEFAULT_BUTTONS.filter((button) => button.parentId === null);
    expect(roots.map((button) => button.id)).toEqual(['home:standard', 'home:conversational']);
    expect(DEFAULT_BUTTONS.find((button) => button.id === 'button:something-else')?.builtIn).toBe(true);
    expect(DEFAULT_BUTTONS.find((button) => button.id === 'button:family-question')?.builtIn).toBe(true);
    expect(DEFAULT_BUTTONS.filter((button) => button.action === 'option')).toHaveLength(16);
  });

  it('migrates legacy custom buttons and hidden/edited built-ins', () => {
    const buttons = migrateLegacyButtons({
      hiddenCategoryIds: ['family'],
      hiddenOptionIds: ['needs:water'],
      options: [{ id: 'custom_1', categoryId: 'needs', label: 'Juice', message: 'Please bring juice.' }],
      standardOverrides: {
        'category:comfort': { en: { label: 'My comfort' } },
        'needs:food': { nl: { label: 'Soep', message: 'Ik wil graag soep.' } },
      },
    });
    const comfort = buttons.find((button) => button.id === 'category:comfort');
    const family = buttons.find((button) => button.id === 'category:family');
    const water = buttons.find((button) => button.id === 'option:needs:water');
    const food = buttons.find((button) => button.id === 'option:needs:food');
    expect(comfort?.label.en).toBe('My comfort');
    expect(family?.hidden).toBe(true);
    expect(water?.hidden).toBe(true);
    expect(food?.label.nl).toBe('Soep');
    expect(buttons.find((button) => button.optionId === 'custom_1')?.builtIn).toBe(false);
    expect(toCustomState(buttons).options[0]).toEqual({
      id: 'custom_1', categoryId: 'needs', label: 'Juice', message: 'Please bring juice.',
    });
  });

  it('reorders siblings without moving buttons into another menu', () => {
    const original = [...DEFAULT_BUTTONS];
    const reordered = moveButton(original, 'home:conversational', -1);
    expect(reordered.filter((button) => button.parentId === null).map((button) => button.id))
      .toEqual(['home:conversational', 'home:standard']);
    expect(reordered.filter((button) => button.parentId === 'home:standard').map((button) => button.id))
      .toEqual(original.filter((button) => button.parentId === 'home:standard').map((button) => button.id));
  });

  it('migrates saved custom buttons without clearing existing preferences', () => {
    const values = new Map<string, string>([
      ['heard.custom.v1', JSON.stringify({
        hiddenCategoryIds: [],
        hiddenOptionIds: [],
        options: [{ id: 'juice', categoryId: 'needs', label: 'Juice', message: 'Please bring juice.' }],
        standardOverrides: {},
      })],
      ['heard.lang.v1', 'nl'],
      ['heard.speech.v1', 'false'],
    ]);
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => { values.set(key, value); },
      removeItem: (key: string) => { values.delete(key); },
    });

    const migrated = loadButtons();

    expect(migrated.find((button) => button.optionId === 'juice')?.label.en).toBe('Juice');
    expect(values.has('heard.buttons.v1')).toBe(true);
    expect(values.get('heard.lang.v1')).toBe('nl');
    expect(values.get('heard.speech.v1')).toBe('false');
    expect(values.has('heard.custom.v1')).toBe(true);
  });
});
