export type Lang = 'en' | 'nl' | 'sv';

export type CategoryId = 'comfort' | 'needs' | 'family' | 'feelings';

export interface LocalizedString {
  en: string;
  nl: string;
  sv: string;
}

export interface Option {
  id: string;
  label: LocalizedString;
  icon?: string;
  compose?: LocalizedString;
}

export interface FlowNode {
  id: string;
  prompt: LocalizedString;
  options: Option[];
}

export interface CategoryDef {
  id: CategoryId;
  label: LocalizedString;
  icon: string;
  color: string;
  startNodeId: string;
}

export type CaregiverButtonAction = 'menu' | 'category' | 'option' | 'question' | 'other' | 'message';

export interface CaregiverButton {
  id: string;
  parentId: string | null;
  action: CaregiverButtonAction;
  label: LocalizedString;
  message?: LocalizedString;
  categoryId?: CategoryId;
  optionId?: string;
  builtIn: boolean;
  hidden: boolean;
}

export interface MessageRecord {
  id: string;
  createdAt: string;
  lang: Lang;
  categoryId: CategoryId | 'other' | 'question';
  categoryLabel: string;
  selections: { nodeId: string; optionId: string; label: string; source?: 'patient' | 'endorsed-suggestion' }[];
  message: string;
  confirmed: true;
  source: 'patient';
}

export interface InteractionStats {
  categoryCounts: Record<string, number>;
  optionCounts: Record<string, number>;
  lastUsed: Record<string, string>;
}

export interface Suggestion {
  label: string;
  category?: string;
  reason?: string;
  kind?: 'followup' | 'option' | 'phrase';
}

export interface AnswerOption {
  label: string;
  reason?: string;
  source?: 'ai' | 'history' | 'custom' | 'fixed';
  intent?: 'affirmative' | 'negative' | 'uncertain';
}

export type StandardButtonOverrides = Record<string, Partial<Record<Lang, { label?: string; message?: string }>>>;
