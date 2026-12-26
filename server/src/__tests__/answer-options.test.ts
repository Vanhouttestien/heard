import { describe, it, expect } from 'vitest';
import { fallbackAnswerOptions } from '../ai/ollama.js';
import { AnswerOptionsRequestSchema, AnswerOptionsResponseSchema } from '../ai/schema.js';

const baseRequest = {
  lang: 'en' as const,
  question: 'Do you want some water?',
  fixedOptions: ['Yes', 'No', 'Not sure'],
  confirmedHistory: [{ categoryLabel: 'Everyday needs', optionLabels: ['Water', 'Food'] }],
  categoryOptions: [{ categoryId: 'needs', categoryLabel: 'Everyday needs', optionLabels: ['Water'] }],
  customLabels: ['Juice'],
};

describe('answer options', () => {
  it('validates request and response schemas', () => {
    expect(AnswerOptionsRequestSchema.safeParse(baseRequest).success).toBe(true);
    expect(AnswerOptionsResponseSchema.safeParse({ options: [
      { label: 'Yes, water please', source: 'ai', intent: 'affirmative' },
      { label: 'No, thank you', source: 'ai', intent: 'negative' },
      { label: 'I am not sure', source: 'ai', intent: 'uncertain' },
    ] }).success).toBe(true);
    expect(AnswerOptionsResponseSchema.safeParse({ options: [{ label: 'Yes' }] }).success).toBe(false);
    expect(AnswerOptionsResponseSchema.safeParse({ options: [
      { label: 'Yes', intent: 'affirmative' },
      { label: 'yes ', intent: 'negative' },
      { label: 'Not sure', intent: 'uncertain' },
    ] }).success).toBe(false);
    expect(AnswerOptionsResponseSchema.safeParse({ options: [
      { label: 'Yes', intent: 'affirmative' },
      { label: 'No', intent: 'affirmative' },
      { label: 'Not sure', intent: 'uncertain' },
    ] }).success).toBe(false);
    expect(() => AnswerOptionsRequestSchema.parse({ lang: 'de', question: 'x', fixedOptions: [] })).toThrow();
  });

  it('fallback always returns the three fixed answers', () => {
    const res = fallbackAnswerOptions(baseRequest);
    expect(res.options.map((o) => o.label)).toEqual(['Yes', 'No', 'Not sure']);
    expect(res.options).toHaveLength(3);
  });

  it('uses localized standard answers supplied by the client', () => {
    expect(fallbackAnswerOptions({ ...baseRequest, lang: 'nl', fixedOptions: ['Ja', 'Nee', 'Niet zeker'] }).options[0].label).toBe('Ja');
    expect(fallbackAnswerOptions({ ...baseRequest, lang: 'sv', fixedOptions: ['Ja', 'Nej', 'Osäker'] }).options[0].label).toBe('Ja');
  });
});
