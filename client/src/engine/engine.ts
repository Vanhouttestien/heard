import { CATEGORIES, NODES, UI, t } from '../data/flows';
import { toEngineOption, type CustomOption } from '../lib/custom';
import type { CategoryId, FlowNode, Lang, MessageRecord, Option, StandardButtonOverrides } from '../types';

let customOptions: CustomOption[] = [];
let hiddenOptionIds: string[] = [];
let standardOverrides: StandardButtonOverrides = {};
let orderedOptionIds: Record<string, string[]> = {};

export function setCustomOptions(
  options: CustomOption[],
  hiddenIds: string[] = [],
  overrides: StandardButtonOverrides = {},
  order: Record<string, string[]> = {},
) {
  customOptions = options;
  hiddenOptionIds = hiddenIds;
  standardOverrides = overrides;
  orderedOptionIds = order;
}

function nodeOptions(nodeId: string): Option[] {
  const node = NODES[nodeId];
  const categoryId = nodeId.replace(/\.start$/, '');
  const standard = (node?.options ?? [])
    .filter((option) => !hiddenOptionIds.includes(`${categoryId}:${option.id}`))
  const extras = customOptions
    .filter((o) => `${o.categoryId}.start` === nodeId && !hiddenOptionIds.includes(`${categoryId}:${o.id}`))
    .map(toEngineOption);
  const all = [...standard, ...extras].map((option) => {
      const localized = standardOverrides[`${categoryId}:${option.id}`] ?? {};
      const label = { ...option.label };
      const compose = { ...(option.compose ?? option.label) };
      for (const lang of ['en', 'nl', 'sv'] as const) {
        if (localized[lang]?.label) label[lang] = localized[lang].label;
        if (localized[lang]?.message) compose[lang] = localized[lang].message;
      }
      return { ...option, label, compose };
    });
  const order = orderedOptionIds[categoryId] ?? [];
  return all.sort((a, b) => {
    const ai = order.indexOf(a.id);
    const bi = order.indexOf(b.id);
    return (ai < 0 ? Number.MAX_SAFE_INTEGER : ai) - (bi < 0 ? Number.MAX_SAFE_INTEGER : bi);
  });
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
  return {
    ...c,
    label: {
      ...c.label,
      ...Object.fromEntries(
        (['en', 'nl', 'sv'] as const)
          .filter((lang) => standardOverrides[`category:${id}`]?.[lang]?.label)
          .map((lang) => [lang, standardOverrides[`category:${id}`]![lang]!.label]),
      ),
    },
  };
}

export function getNode(nodeId: string): FlowNode {
  const node = NODES[nodeId];
  const options = nodeOptions(nodeId);
  if (!node && options.length === 0) throw new Error(`Unknown node: ${nodeId}`);
  return {
    id: nodeId,
    prompt: node?.prompt ?? UI.somethingElse,
    options,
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
    categoryLabel: cat ? t(getCategory(categoryId as CategoryId).label, lang) : categoryId === 'question' ? t(UI.questionCategoryLabel, lang) : t(UI.somethingElse, lang),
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
