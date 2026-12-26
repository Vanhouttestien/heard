import { CATEGORIES, NODES, UI, t } from '../data/flows';
import { toEngineOption, type CustomOption } from '../lib/custom';
import type { CategoryId, FlowNode, Lang, MessageRecord, Option } from '../types';

let customOptions: CustomOption[] = [];

export function setCustomOptions(options: CustomOption[]) {
  customOptions = options;
}

function nodeOptions(nodeId: string): Option[] {
  const node = NODES[nodeId];
  const extras = customOptions
    .filter((o) => `${o.categoryId}.start` === nodeId)
    .map(toEngineOption);
  return node ? [...node.options, ...extras] : extras;
}

function findOption(nodeId: string, optionId: string): Option | undefined {
  return nodeOptions(nodeId).find((o) => o.id === optionId);
}

export interface Selection {
  nodeId: string;
  optionId: string;
  inlineLabel?: string;
  inlineCompose?: string;
  source?: 'patient' | 'endorsed-suggestion';
}

export function getCategory(id: CategoryId) {
  const c = CATEGORIES.find((x) => x.id === id);
  if (!c) throw new Error(`Unknown category: ${id}`);
  return c;
}

export function getNode(nodeId: string): FlowNode {
  const node = NODES[nodeId];
  const extras = customOptions
    .filter((o) => `${o.categoryId}.start` === nodeId)
    .map(toEngineOption);
  if (!node && extras.length === 0) throw new Error(`Unknown node: ${nodeId}`);
  return {
    id: nodeId,
    prompt: node?.prompt ?? UI.somethingElse,
    options: [...(node?.options ?? []), ...extras],
  };
}

export function getOption(nodeId: string, optionId: string): Option {
  const opt = findOption(nodeId, optionId);
  if (!opt) throw new Error(`Unknown option ${optionId} on ${nodeId}`);
  return opt;
}

export function startCategory(categoryId: CategoryId): { nodeId: string; selections: Selection[] } {
  const cat = getCategory(categoryId);
  return { nodeId: cat.startNodeId, selections: [] };
}

export interface StepResult {
  done: boolean;
  nextNodeId?: string;
  selections: Selection[];
}

export function applySelection(
  currentNodeId: string,
  optionId: string,
  prevSelections: Selection[],
): StepResult {
  getOption(currentNodeId, optionId);
  return { done: true, selections: [...prevSelections, { nodeId: currentNodeId, optionId, source: 'patient' as const }] };
}

export function applyEndorsedSuggestion(prevSelections: Selection[], label: string, compose: string): Selection[] {
  return [
    ...prevSelections,
    {
      nodeId: 'other.clarify',
      optionId: 'endorsed-suggestion',
      inlineLabel: label,
      inlineCompose: compose,
      source: 'endorsed-suggestion',
    },
  ];
}

function selectionOption(sel: Selection): Option | undefined {
  return findOption(sel.nodeId, sel.optionId);
}

export function selectionLabel(sel: Selection, lang: Lang): string {
  if (sel.inlineLabel) return sel.inlineLabel;
  const opt = selectionOption(sel);
  return opt ? t(opt.label, lang) : '';
}

export function selectionCompose(sel: Selection, lang: Lang): string {
  if (sel.inlineCompose) return sel.inlineCompose;
  const opt = selectionOption(sel);
  if (!opt) return selectionLabel(sel, lang);
  return opt.compose ? t(opt.compose, lang) : t(opt.label, lang);
}

export function buildMessage(categoryId: CategoryId | 'other' | 'question', selections: Selection[], lang: Lang): string {
  const endorsed = selections.find((s) => s.source === 'endorsed-suggestion');
  if (endorsed) {
    const generic = selections
      .filter((s) => s !== endorsed)
      .map((s) => selectionCompose(s, lang))
      .join(' ')
      .trim();
    return `${generic} ${selectionCompose(endorsed, lang)}`.replace(/\s+/g, ' ').trim();
  }
  const body = selections.map((s) => selectionCompose(s, lang)).join(' ').replace(/\s+/g, ' ').trim();
  if (!body) {
    if (categoryId === 'other') return t(UI.somethingElse, lang);
    if (categoryId === 'question') return t(UI.questionCategoryLabel, lang);
    return t(getCategory(categoryId).label, lang);
  }
  return body;
}

export function createRecord(params: {
  categoryId: CategoryId | 'other' | 'question';
  selections: Selection[];
  lang: Lang;
  now?: Date;
}): MessageRecord {
  const { categoryId, selections, lang } = params;
  const cat = CATEGORIES.find((c) => c.id === categoryId);
  const now = params.now ?? new Date();
  return {
    id: `msg_${now.getTime()}_${Math.random().toString(36).slice(2, 8)}`,
    createdAt: now.toISOString(),
    lang,
    categoryId,
    categoryLabel: cat ? t(cat.label, lang) : categoryId === 'question' ? t(UI.questionCategoryLabel, lang) : t(UI.somethingElse, lang),
    selections: selections.map((s) => ({
      nodeId: s.nodeId,
      optionId: s.optionId,
      label: selectionLabel(s, lang),
      source: s.source,
    })),
    message: buildMessage(categoryId, selections, lang),
    confirmed: true,
    source: 'patient',
  };
}

export function selectionLabels(selections: Selection[], lang: Lang): string[] {
  return selections.map((s) => selectionLabel(s, lang));
}

export function clarificationCompose(label: string, lang: Lang): string {
  if (lang === 'nl') return `Zou dit het zijn: ${label}?`;
  if (lang === 'sv') return `Kan det vara: ${label}?`;
  return `Could it be: ${label}?`;
}
