import { describe, it, expect } from 'vitest';
import { SuggestionsResponseSchema, PersonalizationResponseSchema, SuggestionsRequestSchema } from '../ai/schema.js';

describe('AI schema validation', () => {
  it('accepts a valid suggestions response', () => {
    const v = SuggestionsResponseSchema.parse({
      suggestions: [{ label: 'Do you need help now?', kind: 'followup', reason: 'clarify urgency' }],
    });
    expect(v.suggestions[0].label).toContain('help');
  });

  it('rejects invalid suggestions response', () => {
    expect(() => SuggestionsResponseSchema.parse({ suggestions: [{ nope: true }] })).toThrow();
  });

  it('accepts valid personalization response', () => {
    const v = PersonalizationResponseSchema.parse({
      orderedCategoryIds: ['position', 'pain', 'water_food'],
      highlightedOptionIds: [],
      rationale: 'Based on previous confirmed choices.'
    });
    expect(v.orderedCategoryIds[0]).toBe('position');
  });

  it('rejects bad request payload', () => {
    expect(() => SuggestionsRequestSchema.parse({ lang: 'de' })).toThrow();
  });
});
