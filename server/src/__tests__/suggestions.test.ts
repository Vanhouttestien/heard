import { describe, it, expect } from 'vitest';
import { fallbackSuggestions } from '../ai/ollama.js';

describe('clarification fallback suggestions', () => {
  it('prioritizes previously confirmed options then other categories', () => {
    const res = fallbackSuggestions({
      lang: 'en',
      categoryId: 'other',
      categoryLabel: 'Something else',
      currentPrompt: 'I need help with something else. Please come see me.',
      selectedLabels: ['Something else'],
      availableOptionLabels: ['Sit me up', 'Lie me down', 'Turn me over', 'Fix my pillow'],
      clarificationMode: true,
      confirmedHistory: [
        { categoryLabel: 'Comfort', optionLabels: ['Sit me up', 'Turn me over'] },
        { categoryLabel: 'Everyday needs', optionLabels: ['Water'] },
      ],
      categoryOptions: [
        { categoryId: 'comfort', categoryLabel: 'Comfort', optionLabels: ['Sit me up', 'Fix my pillow'] },
        { categoryId: 'family', categoryLabel: 'Family', optionLabels: ['Call my family'] },
      ],
    });
    expect(res.suggestions[0].label).toBe('Water');
    expect(res.suggestions[0].reason).toBe('Chosen before');
    expect(res.suggestions.some((s) => s.label === 'Call my family')).toBe(true);
    expect(res.suggestions.every((s) => !['Sit me up', 'Turn me over'].includes(s.label))).toBe(true);
  });

  it('always offers a way to ask family to come', () => {
    const res = fallbackSuggestions({
      lang: 'nl',
      categoryId: 'other',
      categoryLabel: 'Iets anders',
      currentPrompt: 'Ik heb hulp nodig met iets anders.',
      selectedLabels: [],
      availableOptionLabels: [],
      clarificationMode: true,
    });
    expect(res.suggestions.some((s) => s.label === 'Kom alstublieft even bij me')).toBe(true);
  });
});
