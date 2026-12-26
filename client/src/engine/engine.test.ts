import { afterEach, describe, it, expect } from 'vitest';
import { applyEndorsedSuggestion, applySelection, buildMessage, clarificationCompose, createRecord, getNode, setCustomOptions, startCategory } from './engine';

afterEach(() => setCustomOptions([]));

describe('communication engine', () => {
  it('starts a category at its start node', () => {
    const s = startCategory('comfort');
    expect(s.nodeId).toBe('comfort.start');
    expect(s.selections).toEqual([]);
  });

  it('finishes a one-tap flow and builds a confirmed message', () => {
    const s = startCategory('comfort');
    const r = applySelection(s.nodeId, 'sit_up', s.selections);
    expect(r.done).toBe(true);
    expect(buildMessage('comfort', r.selections, 'en')).toBe('Please sit me up.');
  });

  it('translates confirmed messages', () => {
    const s = startCategory('needs');
    const r = applySelection(s.nodeId, 'water', s.selections);
    expect(buildMessage('needs', r.selections, 'nl')).toContain('water');
    expect(buildMessage('needs', r.selections, 'sv')).toContain('vatten');
  });

  it('includes a patient-endorsed AI clarification in the message', () => {
    const generic = [{ nodeId: 'other.start', optionId: 'not_listed', inlineCompose: 'I need help with something else.', source: 'patient' as const }];
    const selections = applyEndorsedSuggestion(generic, 'Sit me up', clarificationCompose('Sit me up', 'en'));
    expect(buildMessage('other', selections, 'en')).toContain('Could it be: Sit me up?');
  });

  it('creates a confirmed record with metadata', () => {
    const rec = createRecord({
      categoryId: 'family',
      selections: [{ nodeId: 'family.start', optionId: 'call' }],
      lang: 'en',
      now: new Date('2026-01-01T00:00:00Z'),
    });
    expect(rec.confirmed).toBe(true);
    expect(rec.source).toBe('patient');
    expect(rec.message).toBe('Please call my family.');
  });

  it('merges custom buttons into their category start node', () => {
    setCustomOptions([{ id: 'c1', categoryId: 'needs', label: 'Juice', message: 'I would like juice, please.' }]);
    const node = getNode('needs.start');
    expect(node.options.map((o) => o.label.en)).toContain('Juice');
    const r = applySelection('needs.start', 'c1', []);
    expect(buildMessage('needs', r.selections, 'en')).toBe('I would like juice, please.');
  });

  it('builds a confirmed answer record for a family question without assuming a category', () => {
    const rec = createRecord({
      categoryId: 'question',
      selections: [{ nodeId: 'question.answer', optionId: 'answer', inlineLabel: 'Yes, water please', inlineCompose: 'Yes, water please', source: 'patient' }],
      lang: 'en',
      now: new Date('2026-01-01T00:00:00Z'),
    });
    expect(rec.categoryLabel).toBe('Family question');
    expect(rec.message).toBe('Yes, water please');
    expect(rec.confirmed).toBe(true);
  });
});
