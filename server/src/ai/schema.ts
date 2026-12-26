import { z } from 'zod';

export const SuggestionSchema = z.object({
  label: z.string().min(1).max(120),
  category: z.string().min(1).max(40).optional(),
  reason: z.string().min(1).max(160).optional(),
  kind: z.enum(['followup', 'option', 'phrase']).optional(),
});

export const SuggestionsResponseSchema = z.object({
  suggestions: z.array(SuggestionSchema).max(6),
});
export type SuggestionsResponse = z.infer<typeof SuggestionsResponseSchema>;

export const PersonalizationResponseSchema = z.object({
  orderedCategoryIds: z.array(z.string().min(1)).min(1).max(12),
  highlightedOptionIds: z.array(z.string().min(1)).max(20).default([]),
  rationale: z.string().min(1).max(200),
});
export type PersonalizationResponse = z.infer<typeof PersonalizationResponseSchema>;

export const SuggestionsRequestSchema = z.object({
  lang: z.enum(['en', 'nl', 'sv']),
  categoryId: z.string().min(1),
  categoryLabel: z.string().min(1),
  currentPrompt: z.string().min(1),
  selectedLabels: z.array(z.string()).max(10),
  availableOptionLabels: z.array(z.string()).max(20),
  recentConfirmedMessages: z.array(z.string()).max(10).optional(),
  clarificationMode: z.boolean().optional(),
  confirmedHistory: z.array(z.object({
    categoryLabel: z.string().min(1),
    optionLabels: z.array(z.string().min(1)).max(20),
  })).max(20).optional(),
  categoryOptions: z.array(z.object({
    categoryId: z.string().min(1),
    categoryLabel: z.string().min(1),
    optionLabels: z.array(z.string().min(1)).max(20),
  })).max(12).optional(),
});
export type SuggestionsRequest = z.infer<typeof SuggestionsRequestSchema>;

export const PersonalizationRequestSchema = z.object({
  lang: z.enum(['en', 'nl', 'sv']),
  categoryIds: z.array(z.string().min(1)).min(1).max(12),
  history: z.array(z.object({
    categoryId: z.string().min(1),
    optionIds: z.array(z.string().min(1)).max(20),
    confirmed: z.literal(true),
  })).max(200),
});
export type PersonalizationRequest = z.infer<typeof PersonalizationRequestSchema>;

export const TranscribeResponseSchema = z.object({
  text: z.string().min(1).max(500),
});
export type TranscribeResponse = z.infer<typeof TranscribeResponseSchema>;

export const AnswerOptionSchema = z.object({
  label: z.string().min(1).max(80),
  reason: z.string().max(120).optional(),
  source: z.enum(['ai', 'history', 'custom', 'fixed']).optional(),
  intent: z.enum(['affirmative', 'negative', 'uncertain']),
});
export type AnswerOption = z.infer<typeof AnswerOptionSchema>;

export const AnswerOptionsRequestSchema = z.object({
  lang: z.enum(['en', 'nl', 'sv']),
  question: z.string().trim().min(2).max(300),
  fixedOptions: z.array(z.string().min(1).max(60)).length(3)
    .refine((options) => new Set(options.map((option) => option.trim().toLowerCase())).size === 3),
  confirmedHistory: z.array(z.object({
    categoryLabel: z.string().min(1),
    optionLabels: z.array(z.string().min(1)).max(20),
  })).max(20).optional(),
  categoryOptions: z.array(z.object({
    categoryId: z.string().min(1),
    categoryLabel: z.string().min(1),
    optionLabels: z.array(z.string().min(1)).max(20),
  })).max(12).optional(),
  customLabels: z.array(z.string().min(1).max(80)).max(40).optional(),
  previousAnswerSets: z.array(z.array(z.string().min(1).max(80)).length(3)).max(5).optional(),
});
export type AnswerOptionsRequest = z.infer<typeof AnswerOptionsRequestSchema>;

export const AnswerOptionsResponseSchema = z.object({
  options: z.array(AnswerOptionSchema).length(3)
    .refine((options) =>
      new Set(options.map((option) => option.label.trim().toLowerCase())).size === 3 &&
      new Set(options.map((option) => option.intent)).size === 3),
});
export type AnswerOptionsResponse = z.infer<typeof AnswerOptionsResponseSchema>;

export const GeneratedAnswerOptionsSchema = z.object({
  options: z.array(z.object({
    label: z.string().min(1).max(80),
    reason: z.string().max(120).optional(),
  })).length(3)
    .refine((options) => new Set(options.map((option) => option.label.trim().toLowerCase())).size === 3),
});
