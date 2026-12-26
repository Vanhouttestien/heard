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
    expect(AnswerOptionsResponseSchema.safeParse({ options: [{ label: 'Yes, water please', source: 'ai' }] }).success).toBe(true);
    expect(() => AnswerOptionsRequestSchema.parse({ lang: 'de', question: 'x', fixedOptions: [] })).toThrow();
  });

  it('fallback always includes fixed options plus confirmed/custom labels without duplicates', () => {
    const res = fallbackAnswerOptions(baseRequest);
    expect(res.options.slice(0, 3).map((o) => o.label)).toEqual(['Yes', 'No', 'Not sure']);
    const labels = res.options.map((o) => o.label);
    expect(labels).toContain('Juice');
    expect(labels).toContain('Water');
    expect(new Set(labels.map((l) => l.toLowerCase())).size).toBe(labels.length);
    expect(res.options.length).toBeLessThanOrEqual(8);
  });

  it('uses localized standard answers supplied by the client', () => {
    expect(fallbackAnswerOptions({ ...baseRequest, lang: 'nl', fixedOptions: ['Ja', 'Nee', 'Niet zeker'] }).options[0].label).toBe('Ja');
    expect(fallbackAnswerOptions({ ...baseRequest, lang: 'sv', fixedOptions: ['Ja', 'Nej', 'Osäker'] }).options[0].label).toBe('Ja');
  });
});
