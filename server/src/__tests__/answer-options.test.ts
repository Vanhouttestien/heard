import { describe, it, expect, vi } from 'vitest';
import { fallbackAnswerOptions, getAnswerOptions } from '../ai/ollama.js';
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
    expect(AnswerOptionsRequestSchema.safeParse({
      ...baseRequest,
      previousAnswerSets: [['Yes', 'No', 'Not sure']],
    }).success).toBe(true);
    expect(AnswerOptionsRequestSchema.safeParse({
      ...baseRequest,
      previousAnswerSets: [['Yes', 'No']],
    }).success).toBe(false);
    expect(() => AnswerOptionsRequestSchema.parse({ lang: 'de', question: 'x', fixedOptions: [] })).toThrow();
  });

  it('fallback always returns the three fixed answers', () => {
    const res = fallbackAnswerOptions(baseRequest);
    expect(res.options.map((o) => o.label)).toEqual(['Yes', 'No', 'Not sure']);
    expect(res.options).toHaveLength(3);
    expect(res.options.every((option) => option.reason === undefined)).toBe(true);
  });

  it('uses localized standard answers supplied by the client', () => {
    expect(fallbackAnswerOptions({ ...baseRequest, lang: 'nl', fixedOptions: ['Ja', 'Nee', 'Niet zeker'] }).options[0].label).toBe('Ja');
    expect(fallbackAnswerOptions({ ...baseRequest, lang: 'sv', fixedOptions: ['Ja', 'Nej', 'Osäker'] }).options[0].label).toBe('Ja');
  });

  it.each([
    { lang: 'en' as const, language: 'English', otherLanguages: 'Dutch or Swedish', fixedOptions: ['Yes', 'No', 'Not sure'] },
    { lang: 'nl' as const, language: 'Dutch', otherLanguages: 'English or Swedish', fixedOptions: ['Ja', 'Nee', 'Niet zeker'] },
    { lang: 'sv' as const, language: 'Swedish', otherLanguages: 'English or Dutch', fixedOptions: ['Ja', 'Nej', 'Osäker'] },
  ])('asks Ollama for answers only in $language', async ({ lang, language, otherLanguages, fixedOptions }) => {
    let prompt = '';
    vi.stubGlobal('fetch', async (_input: RequestInfo | URL, init?: RequestInit) => {
      const request = JSON.parse(String(init?.body)) as { messages: { content: string }[] };
      prompt = request.messages[1].content;
      return new Response(JSON.stringify({
        message: {
          content: JSON.stringify({
            options: fixedOptions.map((label, index) => ({
              label,
              reason: label,
            })),
          }),
        },
      }), { status: 200 });
    });

    try {
      const response = await getAnswerOptions({
        ...baseRequest,
        lang,
        fixedOptions,
        previousAnswerSets: [['Earlier yes', 'Earlier no', 'Earlier maybe']],
      });
      expect(response.options.map((option) => option.intent)).toEqual(['affirmative', 'negative', 'uncertain']);
      expect(prompt).toContain(`Selected response language: ${language} (locale ${lang}).`);
      expect(prompt).toContain(`do not answer in ${otherLanguages} or any other language`);
      expect(prompt).toContain(`Check that every label and reason is in ${language}`);
      expect(prompt).toContain('Previously generated answer sets (do not repeat these): Set 1: Earlier yes | Earlier no | Earlier maybe');
      expect(prompt).toContain('make this set meaningfully different');
      expect(prompt).toContain('complete, natural response the person could send in each option\'s label');
      expect(prompt).toContain('not only in the optional reason');
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
