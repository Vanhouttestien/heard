import { describe, it, expect } from 'vitest';
import { fallbackPersonalization } from '../ai/ollama.js';

describe('personalization fallback', () => {
  it('orders categories by confirmed frequency deterministically', () => {
    const res = fallbackPersonalization({
      lang: 'en',
      categoryIds: ['pain', 'breathing', 'water_food', 'position'],
      history: [
        { categoryId: 'position', optionIds: ['up'], confirmed: true },
        { categoryId: 'position', optionIds: ['side'], confirmed: true },
        { categoryId: 'pain', optionIds: ['head'], confirmed: true },
      ],
    });
    expect(res.orderedCategoryIds.slice(0, 2)).toEqual(['position', 'pain']);
    expect(res.orderedCategoryIds).toHaveLength(4);
    expect(res.rationale.length).toBeGreaterThan(0);
  });

  it('keeps original order for ties', () => {
    const res = fallbackPersonalization({
      lang: 'nl',
      categoryIds: ['pain', 'breathing', 'water_food'],
      history: [],
    });
    expect(res.orderedCategoryIds).toEqual(['pain', 'breathing', 'water_food']);
  });
});
