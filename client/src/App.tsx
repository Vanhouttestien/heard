import { useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent, type ReactNode, type RefObject } from 'react';
import {
  ArrowLeft, Home, Languages, MessageCircleMore, RefreshCw,
  Sparkles, CheckCircle2, XCircle, SlidersHorizontal, Plus, Trash2,
  Mic, Square, Volume2, VolumeX, Keyboard, Loader2
} from 'lucide-react';
import { CATEGORIES, DEFAULT_BUTTONS, NODES, UI, t } from './data/flows';
import {
  applyEndorsedSuggestion, applySelection, buildMessage, clarificationCompose,
  createRecord, getCategory, getNode, selectionLabels, setCustomOptions, startCategory, type Selection
} from './engine/engine';
import { fetchAnswerOptions, fetchPersonalization, fetchStatus, fetchSuggestions, fetchTranscribe, type StatusResponse } from './lib/api';
import { childrenOf, loadButtons, moveButton, saveButtons, toCustomState } from './lib/buttons';
import { TapLockout } from './lib/input';
import { cancelSpeech, isMicAvailable, isTtsSupported, speak, startRecording, type AudioRecorder } from './lib/speech';
import { loadHoldToSelect, loadLang, loadMessages, loadSpeech, loadStats, loadTapLockoutMs, loadTextScale, recordConfirmed, resetDemo, saveHoldToSelect, saveLang, saveSpeech, saveTapLockoutMs, saveTextScale } from './lib/storage';
import type { AnswerOption, CaregiverButton, CategoryId, Lang, MessageRecord, Suggestion } from './types';

type PatientScreen =
  | { name: 'home' }
  | { name: 'menu'; buttonId: string }
  | { name: 'flow'; categoryId: CategoryId; nodeId: string; selections: Selection[] }
  | { name: 'clarify'; selections: Selection[]; message: string }
  | { name: 'question'; step: 'capture' | 'answers'; question: string; options: AnswerOption[] }
  | { name: 'confirm'; categoryId: CategoryId | 'other' | 'question'; selections: Selection[]; message: string; question?: string }
  | { name: 'done'; record: MessageRecord };

function screenBoundary(screen: PatientScreen): string {
  switch (screen.name) {
    case 'menu': return `menu:${screen.buttonId}`;
    case 'flow': return `flow:${screen.categoryId}:${screen.nodeId}`;
    case 'question': return `question:${screen.step}`;
    case 'confirm': return `confirm:${screen.categoryId}`;
    default: return screen.name;
  }
}

const DEFAULT_ORDER: string[] = CATEGORIES.map((c) => c.id);

const ICONS: Record<string, typeof Home> = {
  BedDouble: Home,
  CupSoda: MessageCircleMore,
  Users: MessageCircleMore,
  Smile: MessageCircleMore,
};

export function App() {
  const [lang, setLang] = useState<Lang>(loadLang());
  const [textScale, setTextScale] = useState<number>(loadTextScale());
  const [speechOn, setSpeechOn] = useState<boolean>(loadSpeech);
  const [view, setView] = useState<'patient' | 'customize'>('patient');
  const [caregiverMenuOpen, setCaregiverMenuOpen] = useState(false);
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);
  const [screen, setScreenState] = useState<PatientScreen>({ name: 'home' });
  const [messages, setMessages] = useState<MessageRecord[]>(loadMessages());
  const [buttons, setButtons] = useState<CaregiverButton[]>(loadButtons);
  const [aiStatus, setAiStatus] = useState<StatusResponse | null>(null);
  const [aiStatusUnavailable, setAiStatusUnavailable] = useState(false);
  const [answerAiError, setAnswerAiError] = useState<string | null>(null);
  const custom = useMemo(() => toCustomState(buttons), [buttons]);
  const [learnedOrder, setLearnedOrder] = useState<string[]>(DEFAULT_ORDER);
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [stats, setStats] = useState(() => loadStats());
  const [questionInput, setQuestionInput] = useState('');
  const [answerGeneration, setAnswerGeneration] = useState(0);
  const [answerAiUnavailable, setAnswerAiUnavailable] = useState(false);
  const previousAnswerSetsRef = useRef<string[][]>([]);
  const answerHistoryQuestionRef = useRef<string | null>(null);
  const [recording, setRecording] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [sttError, setSttError] = useState<string | null>(null);
  const [tapLockoutMs, setTapLockoutMs] = useState(loadTapLockoutMs);
  const [holdToSelect, setHoldToSelect] = useState(loadHoldToSelect);
  const recorderRef = useRef<AudioRecorder | null>(null);
  const questionInputRef = useRef<HTMLTextAreaElement>(null);
  const caregiverPressRef = useRef<number | null>(null);
  const tapLockoutRef = useRef(new TapLockout());
  const tapLockoutMsRef = useRef(tapLockoutMs);
  const holdTimerRef = useRef<number | null>(null);
  const holdTargetRef = useRef<HTMLButtonElement | null>(null);

  function setScreen(next: PatientScreen | ((previous: PatientScreen) => PatientScreen)) {
    setScreenState((previous) => {
      const nextScreen = typeof next === 'function' ? next(previous) : next;
      if (screenBoundary(previous) !== screenBoundary(nextScreen)) {
        tapLockoutRef.current.start(tapLockoutMsRef.current);
      }
      return nextScreen;
    });
  }

  useEffect(() => { saveLang(lang); }, [lang]);
  useEffect(() => { saveTextScale(textScale); }, [textScale]);
  useEffect(() => { saveSpeech(speechOn); }, [speechOn]);
  useEffect(() => { tapLockoutMsRef.current = tapLockoutMs; saveTapLockoutMs(tapLockoutMs); }, [tapLockoutMs]);
  useEffect(() => { saveHoldToSelect(holdToSelect); }, [holdToSelect]);
  useEffect(() => { saveButtons(buttons); }, [buttons]);
  useEffect(() => {
    if (!caregiverMenuOpen) return;
    let cancelled = false;
    setAiStatus(null);
    setAiStatusUnavailable(false);
    fetchStatus().then((status) => {
      if (!cancelled) setAiStatus(status);
    }).catch(() => {
      if (!cancelled) setAiStatusUnavailable(true);
    });
    return () => { cancelled = true; };
  }, [caregiverMenuOpen]);
  const optionOrder = useMemo(() => {
    const order: Record<string, string[]> = {};
    for (const button of buttons) {
      if (button.action === 'option' && button.categoryId && button.optionId && !button.hidden) {
        (order[button.categoryId] ||= []).push(button.optionId);
      }
    }
    return order;
  }, [buttons]);
  useEffect(() => { setCustomOptions(custom.options, custom.hiddenOptionIds, custom.standardOverrides, optionOrder); }, [custom, optionOrder]);
  useEffect(() => () => {
    recorderRef.current?.cancel();
    cancelSpeech();
    if (caregiverPressRef.current !== null) window.clearTimeout(caregiverPressRef.current);
    if (holdTimerRef.current !== null) window.clearTimeout(holdTimerRef.current);
  }, []);

  const ttsSupported = isTtsSupported();
  const isAdapted = learnedOrder.join(',') !== DEFAULT_ORDER.join(',');
  const questionStep = screen.name === 'question' && screen.step === 'answers' ? screen.question : null;

  // AI learning: adapt home button order from previously CONFIRMED choices only (frequency fallback when AI is off).
  useEffect(() => {
    let cancelled = false;
    const history = messages
      .filter((m) => m.confirmed && DEFAULT_ORDER.includes(m.categoryId))
      .map((m) => ({
        categoryId: m.categoryId,
        optionIds: m.selections.map((s) => s.optionId),
        confirmed: true as const,
      }));
    if (history.length === 0) {
      setLearnedOrder(DEFAULT_ORDER);
      return;
    }
    fetchPersonalization({ lang, categoryIds: DEFAULT_ORDER, history })
      .then((res) => {
        if (cancelled) return;
        const valid = res.orderedCategoryIds.length === DEFAULT_ORDER.length &&
          DEFAULT_ORDER.every((id) => res.orderedCategoryIds.includes(id));
        setLearnedOrder(valid ? res.orderedCategoryIds : DEFAULT_ORDER);
      })
      .catch(() => { if (!cancelled) setLearnedOrder(DEFAULT_ORDER); });
    return () => { cancelled = true; };
  }, [messages, lang]);

  function goHome() {
    recorderRef.current?.cancel();
    recorderRef.current = null;
    setRecording(false);
    setTranscribing(false);
    setSttError(null);
    cancelSpeech();
    setView('patient');
    setScreen({ name: 'home' });
    setSuggestions([]);
  }

  function startCaregiverPress() {
    if (caregiverPressRef.current !== null) window.clearTimeout(caregiverPressRef.current);
    caregiverPressRef.current = window.setTimeout(() => {
      setCaregiverMenuOpen((open) => !open);
      caregiverPressRef.current = null;
    }, 700);
  }

  function stopCaregiverPress() {
    if (caregiverPressRef.current !== null) {
      window.clearTimeout(caregiverPressRef.current);
      caregiverPressRef.current = null;
    }
  }

  function handlePatientClickCapture(event: ReactMouseEvent<HTMLElement>) {
    if (tapLockoutRef.current.isLocked()) {
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    if (holdToSelect && event.detail > 0) {
      event.preventDefault();
      event.stopPropagation();
    }
  }

  function startHoldSelection(event: ReactPointerEvent<HTMLElement>) {
    if (!holdToSelect || tapLockoutRef.current.isLocked()) return;
    const target = event.target instanceof Element ? event.target.closest('button') : null;
    if (!(target instanceof HTMLButtonElement) || target.disabled) return;
    if (holdTimerRef.current !== null) window.clearTimeout(holdTimerRef.current);
    holdTargetRef.current = target;
    holdTimerRef.current = window.setTimeout(() => {
      if (holdTargetRef.current === target && target.isConnected && !target.disabled) target.click();
      holdTimerRef.current = null;
    }, 700);
  }

  function stopHoldSelection() {
    if (holdTimerRef.current !== null) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    holdTargetRef.current = null;
  }

  function handleCaregiverKeyDown(event: ReactKeyboardEvent<HTMLButtonElement>) {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      setCaregiverMenuOpen((open) => !open);
    }
  }

  function performReset() {
    resetDemo();
    setMessages([]);
    setStats(loadStats());
    setButtons(DEFAULT_BUTTONS.map((button) => ({ ...button, label: { ...button.label }, message: button.message && { ...button.message } })));
    setLearnedOrder(DEFAULT_ORDER);
    setSpeechOn(true);
    setQuestionInput('');
    setCaregiverMenuOpen(false);
    setResetConfirmOpen(false);
    goHome();
  }

  function openCategory(categoryId: CategoryId) {
    const s = startCategory(categoryId);
    setScreen({ name: 'flow', categoryId, nodeId: s.nodeId, selections: s.selections });
    setSuggestions([]);
  }

  function openSomethingElse(button: CaregiverButton) {
    const selections: Selection[] = [{
      nodeId: `button:${button.id}`,
      optionId: button.id,
      inlineLabel: t(button.label, lang),
      inlineCompose: t(button.message ?? button.label, lang),
      source: 'patient',
    }];
    setScreen({ name: 'clarify', selections, message: buildMessage('other', selections, lang) });
  }

  function openDirectMessage(button: CaregiverButton) {
    const label = t(button.label, lang);
    const message = t(button.message ?? button.label, lang);
    const selections: Selection[] = [{
      nodeId: `button:${button.id}`,
      optionId: button.id,
      inlineLabel: label,
      inlineCompose: message,
      source: 'patient',
    }];
    setScreen({ name: 'confirm', categoryId: 'other', selections, message });
  }

  function activateButton(button: CaregiverButton) {
    if (button.hidden) return;
    if (button.action === 'menu') {
      setScreen({ name: 'menu', buttonId: button.id });
    } else if (button.action === 'category' && button.categoryId) {
      openCategory(button.categoryId);
    } else if (button.action === 'question') {
      openFamilyQuestion();
    } else if (button.action === 'other') {
      openSomethingElse(button);
    } else if (button.action === 'message') {
      openDirectMessage(button);
    } else if (button.action === 'option' && button.categoryId && button.optionId) {
      openCategory(button.categoryId);
    }
  }

  function openFamilyQuestion() {
    recorderRef.current?.cancel();
    recorderRef.current = null;
    setRecording(false);
    setTranscribing(false);
    setSttError(null);
    setQuestionInput('');
    setAnswerGeneration(0);
    setAnswerAiUnavailable(false);
    previousAnswerSetsRef.current = [];
    answerHistoryQuestionRef.current = null;
    cancelSpeech();
    setSuggestions([]);
    setScreen({ name: 'question', step: 'capture', question: '', options: [] });
  }

  async function finishRecording() {
    const rec = recorderRef.current;
    recorderRef.current = null;
    setRecording(false);
    if (!rec) return;
    setTranscribing(true);
    setSttError(null);
    try {
      const blob = await rec.stop();
      if (blob.size === 0) {
        setSttError(t(UI.sttUnavailable, lang));
        return;
      }
      const res = await fetchTranscribe(blob, lang);
      if (res.available === false || !res.text.trim()) {
        setSttError(t(UI.sttUnavailable, lang));
        return;
      }
      const text = res.text.trim();
      setQuestionInput(text);
      setScreen((prev) => prev.name === 'question' && prev.step === 'capture' ? { ...prev, question: text, options: [] } : prev);
    } catch {
      setSttError(t(UI.sttUnavailable, lang));
    } finally {
      setTranscribing(false);
    }
  }

  async function handleStartListening() {
    const check = isMicAvailable();
    if (!check.ok) {
      setSttError(t(check.reason === 'insecure' ? UI.micInsecure : UI.micUnsupported, lang));
      return;
    }
    setSttError(null);
    try {
      const rec = await startRecording(() => { void finishRecording(); }, 15000);
      recorderRef.current = rec;
      setRecording(true);
    } catch (err) {
      setSttError(t(err instanceof Error && err.message === 'insecure' ? UI.micInsecure : UI.micUnsupported, lang));
    }
  }

  function handleStopListening() { void finishRecording(); }

  function handleQuestionContinue() {
    const q = questionInput.trim();
    if (q.length < 2) return;
    if (answerHistoryQuestionRef.current !== q) {
      previousAnswerSetsRef.current = [];
      answerHistoryQuestionRef.current = q;
    }
    setSttError(null);
    setScreen({ name: 'question', step: 'answers', question: q, options: [] });
  }

  function handleRegenerateAnswers() {
    if (screen.name !== 'question' || screen.step !== 'answers') return;
    previousAnswerSetsRef.current = [
      ...previousAnswerSetsRef.current,
      screen.options.map((option) => option.label),
    ].slice(-5);
    setScreen({ ...screen, options: [] });
    setAnswerGeneration((generation) => generation + 1);
  }

  function handlePickAnswer(label: string) {
    const selections: Selection[] = [{
      nodeId: 'question.answer',
      optionId: 'answer',
      inlineLabel: label,
      inlineCompose: label,
      source: 'patient',
    }];
    setScreen({ name: 'confirm', categoryId: 'question', selections, message: label, question: screen.name === 'question' ? screen.question : undefined });
  }

  function handleSelectOption(optionId: string) {
    if (screen.name !== 'flow') return;
    const res = applySelection(screen.nodeId, optionId, screen.selections);
    setScreen({ name: 'confirm', categoryId: screen.categoryId, selections: res.selections, message: buildMessage(screen.categoryId, res.selections, lang) });
  }

  function handleSelectSuggestion(label: string) {
    if (screen.name !== 'flow') return;
    const selections = applyEndorsedSuggestion([], label, label);
    setScreen({ name: 'confirm', categoryId: screen.categoryId, selections, message: buildMessage(screen.categoryId, selections, lang) });
  }

  function handleEndorseSuggestion(label: string) {
    if (screen.name !== 'clarify') return;
    const selections = applyEndorsedSuggestion(screen.selections, label, clarificationCompose(label, lang));
    setScreen({ name: 'confirm', categoryId: 'other', selections, message: buildMessage('other', selections, lang) });
  }

  function handleConfirmClarification() {
    if (screen.name !== 'clarify') return;
    setScreen({ name: 'confirm', categoryId: 'other', selections: screen.selections, message: screen.message });
  }

  function handleBack() {
    if (view === 'customize') { goHome(); return; }
    if (screen.name === 'menu') {
      const parent = buttons.find((button) => button.id === screen.buttonId);
      if (parent?.parentId) setScreen({ name: 'menu', buttonId: parent.parentId });
      else goHome();
      return;
    }
    if (screen.name === 'question') {
      if (screen.step === 'answers') {
        setQuestionInput(screen.question);
        setScreen({ name: 'question', step: 'capture', question: screen.question, options: [] });
      } else {
        goHome();
      }
      return;
    }
    if (screen.name === 'flow') {
      if (screen.selections.length === 0) { goHome(); return; }
      const last = screen.selections[screen.selections.length - 1];
      setScreen({ name: 'flow', categoryId: screen.categoryId, nodeId: last.nodeId, selections: screen.selections.slice(0, -1) });
    } else if (screen.name === 'clarify') {
      goHome();
    } else if (screen.name === 'confirm') {
      const last = screen.selections[screen.selections.length - 1];
      if (!last) { goHome(); return; }
      if (screen.categoryId === 'question') {
        setQuestionInput(screen.question || '');
        setScreen(screen.question
          ? { name: 'question', step: 'answers', question: screen.question, options: [] }
          : { name: 'home' });
        return;
      }
      if (last.source === 'endorsed-suggestion') {
        setScreen({ name: 'clarify', selections: screen.selections.slice(0, -1), message: buildMessage('other', screen.selections.slice(0, -1), lang) });
        return;
      }
      if (screen.categoryId === 'other') { goHome(); return; }
      setScreen({ name: 'flow', categoryId: screen.categoryId, nodeId: last.nodeId, selections: screen.selections.slice(0, -1) });
    } else {
      goHome();
    }
  }

  function confirmMessage() {
    if (screen.name !== 'confirm') return;
    const record = createRecord({ categoryId: screen.categoryId, selections: screen.selections, lang });
    const { messages: next, stats: nextStats } = recordConfirmed(record);
    setMessages(next);
    setStats(nextStats);
    setScreen({ name: 'done', record });
    setSuggestions([]);
  }

  function buildSuggestionContext(language: Lang, history: MessageRecord[]) {
    const byCategory = new Map<string, { label: string; options: Map<string, number> }>();
    for (const m of history) {
      if (!m.confirmed) continue;
      const entry = byCategory.get(m.categoryId) || { label: m.categoryLabel, options: new Map<string, number>() };
      for (const sel of m.selections) entry.options.set(sel.label, (entry.options.get(sel.label) || 0) + 1);
      byCategory.set(m.categoryId, entry);
    }
    const confirmedHistory = [...byCategory.values()].map((entry) => ({
      categoryLabel: entry.label,
      optionLabels: [...entry.options.entries()].sort((a, b) => b[1] - a[1]).map(([label]) => label),
    }));
    const categoryOptions = CATEGORIES.filter((category) => !custom.hiddenCategoryIds.includes(category.id)).map((baseCategory) => {
      const c = getCategory(baseCategory.id);
      const customLabels = custom.options
        .filter((o) => o.categoryId === c.id && !custom.hiddenOptionIds.includes(`${c.id}:${o.id}`))
        .map((o) => o.label);
      return {
        categoryId: c.id,
        categoryLabel: t(c.label, language),
        optionLabels: [
          ...Object.values(NODES)
            .filter((node) => node.id.startsWith(`${c.id}.`))
            .flatMap((node) => node.options
              .filter((o) => !custom.hiddenOptionIds.includes(`${c.id}:${o.id}`))
              .map((o) => t(o.label, language))),
          ...customLabels,
        ],
      };
    });
    return { confirmedHistory, categoryOptions };
  }

  // Optional AI suggestions: integrated as buttons when more help is needed; never block communication.
  useEffect(() => {
    if (screen.name !== 'flow' && screen.name !== 'clarify') { setSuggestions([]); return; }
    const clarifying = screen.name === 'clarify';
    const cat = clarifying ? null : getCategory(screen.categoryId);
    const node = clarifying ? null : getNode(screen.nodeId);
    const selections = screen.selections;
    const context = buildSuggestionContext(lang, messages);
    let cancelled = false;
    fetchSuggestions({
      lang,
      categoryId: cat ? cat.id : 'other',
      categoryLabel: cat ? t(cat.label, lang) : t(UI.somethingElse, lang),
      currentPrompt: clarifying ? buildMessage('other', selections, lang) : node ? t(node.prompt, lang) : '',
      selectedLabels: selectionLabels(selections, lang),
      availableOptionLabels: node ? node.options.map((o) => t(o.label, lang)) : [t(UI.somethingElse, lang)],
      recentConfirmedMessages: messages.slice(-3).map((m) => m.message),
      clarificationMode: clarifying,
      confirmedHistory: context.confirmedHistory,
      categoryOptions: context.categoryOptions,
    }).then((res) => {
      if (!cancelled) setSuggestions(res.suggestions || []);
    }).catch(() => {
      if (!cancelled) setSuggestions([]);
    });
    return () => { cancelled = true; };
  }, [screen, lang, messages, custom]);

  // Answer possibilities for a spoken family question; patient picks and confirms as usual.
  useEffect(() => {
    if (!questionStep) return;
    let cancelled = false;
    setAnswerAiUnavailable(false);
    setAnswerAiError(null);
    const context = buildSuggestionContext(lang, messages);
    const fixedOptions = [t(UI.yes, lang), t(UI.no, lang), t(UI.notSure, lang)];
    const fallback = fixedOptions.map((label): AnswerOption => ({ label, reason: t(UI.questionCategoryLabel, lang), source: 'fixed' }));
    fetchAnswerOptions({
      lang,
      question: questionStep,
      fixedOptions,
      confirmedHistory: context.confirmedHistory,
      categoryOptions: context.categoryOptions,
      customLabels: custom.options.map((o) => o.label),
      previousAnswerSets: previousAnswerSetsRef.current,
    }).then((res) => {
      if (cancelled) return;
      const options = res.options.length ? res.options : fallback;
      const unavailable = Boolean(res.unavailable || res.source === 'fallback' || !res.options.length);
      setAnswerAiUnavailable(unavailable);
      setAnswerAiError(unavailable ? res.reason ?? (!res.options.length ? 'empty answer options response' : null) : null);
      setScreen((prev) => prev.name === 'question' && prev.step === 'answers' && prev.question === questionStep
        ? { ...prev, options: options.slice(0, 3) }
        : prev);
    }).catch((error: unknown) => {
      if (cancelled) return;
      setAnswerAiUnavailable(true);
      setAnswerAiError(error instanceof Error ? error.message : 'request failed');
      setScreen((prev) => prev.name === 'question' && prev.step === 'answers' && prev.question === questionStep
        ? { ...prev, options: fallback }
        : prev);
    });
    return () => { cancelled = true; };
  }, [questionStep, lang, messages, custom, answerGeneration]);

  useEffect(() => {
    if (screen.name === 'done' && speechOn) {
      speak(screen.record.message, screen.record.lang);
    } else {
      cancelSpeech();
    }
  }, [screen, speechOn]);

  function handleToggleSpeech() {
    const next = !speechOn;
    setSpeechOn(next);
    if (next && screen.name === 'done') speak(screen.record.message, screen.record.lang);
  }

  return (
    <div className={`${view === 'patient' ? 'h-[100dvh] overflow-hidden flex flex-col' : 'min-h-screen'} bg-calm-50 text-calm-900`} style={{ fontSize: `${16 * textScale}px` }}>
      <header className="relative flex shrink-0 items-center justify-between gap-3 px-4 py-3 bg-white/80 border-b border-slate-200">
        <div className="flex items-center gap-3">
          <button
            type="button"
            aria-label={t(UI.caregiverSettingsHint, lang)}
            title={t(UI.caregiverSettingsHint, lang)}
            onPointerDown={startCaregiverPress}
            onPointerUp={stopCaregiverPress}
            onPointerLeave={stopCaregiverPress}
            onPointerCancel={stopCaregiverPress}
            onContextMenu={(event) => event.preventDefault()}
            onKeyDown={handleCaregiverKeyDown}
            className="w-10 h-10 rounded-xl bg-calm-800 text-white flex items-center justify-center font-bold"
          >H</button>
          <div>
            <div className="text-xl font-semibold text-calm-900 leading-tight">{t(UI.appName, lang)}</div>
            <div className="text-sm text-slate-600 hidden sm:block">{t(UI.tagline, lang)}</div>
          </div>
        </div>
        <div className="flex items-center gap-2 flex-wrap justify-end">
          <button onClick={handleToggleSpeech} disabled={!ttsSupported} className={`px-3 py-2 rounded-lg border text-sm flex items-center gap-2 ${!ttsSupported ? 'bg-slate-100 border-slate-200 text-slate-400' : speechOn ? 'bg-emerald-50 border-emerald-300 text-emerald-900' : 'bg-white border-slate-300 text-slate-700'}`} title={ttsSupported ? (speechOn ? t(UI.speechOn, lang) : t(UI.speechOff, lang)) : t(UI.speechUnavailable, lang)}>
            {speechOn ? <Volume2 size={16} /> : <VolumeX size={16} />}
            <span className="hidden md:inline">{speechOn ? t(UI.speechOn, lang) : t(UI.speechOff, lang)}</span>
          </button>
        </div>
        {caregiverMenuOpen && (
          <div role="dialog" aria-label={t(UI.caregiverSettings, lang)} className="absolute right-3 top-full z-30 mt-2 max-h-[calc(100dvh-5rem)] w-[min(22rem,calc(100vw-1.5rem))] overflow-y-auto rounded-2xl border-2 border-slate-300 bg-white p-4 shadow-xl">
            <div className="mb-4 flex items-center justify-between gap-3">
              <h2 className="text-xl font-bold">{t(UI.caregiverSettings, lang)}</h2>
              <button onClick={() => setCaregiverMenuOpen(false)} className="rounded-lg border border-slate-300 px-3 py-2 text-base">{t(UI.cancel, lang)}</button>
            </div>
            <button onClick={() => setLang((current) => current === 'en' ? 'nl' : current === 'nl' ? 'sv' : 'en')} className="mb-4 flex min-h-[52px] w-full items-center gap-3 rounded-xl border border-slate-300 px-4 text-left font-semibold">
              <Languages size={20} /> {t(UI.language, lang)}: {lang.toUpperCase()}
            </button>
            <div role="status" className="mb-4 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-700">
              <div className="font-semibold">{t(UI.aiConnection, lang)}</div>
              <div>
                {aiStatusUnavailable
                  ? t(UI.aiStatusUnavailable, lang)
                  : !aiStatus
                    ? t(UI.aiChecking, lang)
                    : !aiStatus.connected
                      ? `${t(UI.aiHostUnavailable, lang)} ${aiStatus.baseUrl ?? ''}`
                      : aiStatus.modelAvailable
                        ? `${t(UI.aiConnectedModel, lang)}: ${aiStatus.model}`
                        : `${t(UI.aiModelMissing, lang)} ${aiStatus.model}${aiStatus.models?.length ? ` — ${t(UI.aiAvailableModels, lang)} ${aiStatus.models.join(', ')}` : ''}`}
              </div>
              {answerAiError && <div className="mt-1 text-xs text-rose-800">{t(UI.answerGenerationError, lang)} {answerAiError}</div>}
            </div>
            <label className="mb-5 block text-sm font-semibold text-slate-700">
              {t(UI.textSize, lang)}
              <input type="range" min={1} max={1.6} step={0.05} value={textScale} onChange={(event) => setTextScale(Number(event.target.value))} className="mt-2 w-full" />
            </label>
            <label className="mb-5 block text-sm font-semibold text-slate-700">
              {t(UI.tapDelay, lang)} ({(tapLockoutMs / 1000).toLocaleString(lang, { maximumFractionDigits: 2 })} s)
              <input type="range" min={0} max={3000} step={250} value={tapLockoutMs} onChange={(event) => setTapLockoutMs(Number(event.target.value))} className="mt-2 w-full" />
            </label>
            <label className="mb-5 flex items-center gap-3 text-sm font-semibold text-slate-700">
              <input type="checkbox" checked={holdToSelect} onChange={(event) => setHoldToSelect(event.target.checked)} className="h-5 w-5" />
              {t(UI.holdToSelect, lang)}
            </label>
            <button onClick={() => { setView(view === 'customize' ? 'patient' : 'customize'); setCaregiverMenuOpen(false); setSuggestions([]); }} className={`mb-3 flex min-h-[52px] w-full items-center gap-3 rounded-xl border px-4 text-left font-semibold ${view === 'customize' ? 'bg-calm-800 text-white border-calm-800' : 'border-slate-300 bg-white text-slate-800'}`}>
              <SlidersHorizontal size={20} /> {t(UI.customize, lang)}
            </button>
            <button onClick={() => { setCaregiverMenuOpen(false); setResetConfirmOpen(true); }} className="flex min-h-[52px] w-full items-center gap-3 rounded-xl border border-slate-300 px-4 text-left font-semibold text-slate-700">
              <RefreshCw size={20} /> {t(UI.reset, lang)}
            </button>
          </div>
        )}
      </header>
      {!ttsSupported && (
        <div className="max-w-6xl mx-auto px-4 pt-2 text-sm text-amber-800">{t(UI.speechUnavailable, lang)}</div>
      )}

      <main
        className={`w-full max-w-6xl mx-auto p-3 md:p-6 ${view === 'patient' ? 'patient-main min-h-0 flex-1 overflow-hidden flex flex-col' : ''}`}
        onClickCapture={handlePatientClickCapture}
        onPointerDownCapture={startHoldSelection}
        onPointerUpCapture={stopHoldSelection}
        onPointerCancelCapture={stopHoldSelection}
        onPointerLeave={stopHoldSelection}
      >
        {view === 'customize' ? (
          <CustomizeScreen lang={lang} buttons={buttons} setButtons={setButtons} onDone={goHome} />
        ) : (
          <div className="min-h-0 flex-1 overflow-hidden flex flex-col">
            <div className="patient-navigation mb-3 flex shrink-0 items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <button onClick={handleBack} disabled={screen.name === 'home'} className={`px-5 py-4 rounded-2xl border-2 text-lg font-semibold flex items-center gap-2 min-w-[120px] ${screen.name !== 'home' ? 'bg-white border-slate-300 text-slate-800' : 'bg-slate-100 border-slate-200 text-slate-400'}`}>
                  <ArrowLeft size={24} /> {t(UI.back, lang)}
                </button>
                <button onClick={goHome} className="px-5 py-4 rounded-2xl border-2 border-slate-300 bg-white text-slate-800 text-lg font-semibold flex items-center gap-2 min-w-[120px]">
                  <Home size={24} /> {t(UI.home, lang)}
                </button>
              </div>
              {isAdapted && screen.name === 'home' && (
                <div className="text-sm text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-2 flex items-center gap-2">
                  <Sparkles size={16} /> {t(UI.adaptedOrder, lang)}
                </div>
              )}
            </div>

            <div className="min-h-0 flex-1 overflow-hidden">
              {screen.name === 'home' && <HomeScreen lang={lang} buttons={childrenOf(buttons, null)} onActivate={activateButton} />}
              {screen.name === 'menu' && (
                <MenuScreen lang={lang} button={buttons.find((item) => item.id === screen.buttonId)} buttons={childrenOf(buttons, screen.buttonId)} onActivate={activateButton} />
              )}
              {screen.name === 'flow' && <FlowScreen lang={lang} categoryId={screen.categoryId} nodeId={screen.nodeId} suggestions={suggestions} onSelect={handleSelectOption} onSelectSuggestion={handleSelectSuggestion} />}
              {screen.name === 'clarify' && <ClarifyScreen lang={lang} message={screen.message} suggestions={suggestions} onEndorse={handleEndorseSuggestion} onSendAsIs={handleConfirmClarification} />}
              {screen.name === 'question' && screen.step === 'capture' && (
                <QuestionCaptureScreen
                  lang={lang}
                  value={questionInput}
                  recording={recording}
                  transcribing={transcribing}
                  error={sttError}
                  inputRef={questionInputRef}
                  onChange={setQuestionInput}
                  onStart={handleStartListening}
                  onStop={handleStopListening}
                  onTypeInstead={() => { setSttError(null); questionInputRef.current?.focus(); }}
                  onContinue={handleQuestionContinue}
                />
              )}
              {screen.name === 'question' && screen.step === 'answers' && (
                <QuestionAnswersScreen lang={lang} question={screen.question} options={screen.options} aiUnavailable={answerAiUnavailable} onPick={handlePickAnswer} onRegenerate={handleRegenerateAnswers} />
              )}
              {screen.name === 'confirm' && <ConfirmScreen lang={lang} message={screen.message} onConfirm={confirmMessage} onEdit={handleBack} />}
              {screen.name === 'done' && <DoneScreen lang={lang} record={screen.record} speechOn={speechOn} ttsSupported={ttsSupported} onHome={goHome} onRepeat={() => speak(screen.record.message, screen.record.lang)} />}
            </div>
          </div>
        )}
      </main>
      {resetConfirmOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4" role="presentation">
          <section role="dialog" aria-modal="true" aria-labelledby="reset-confirm-title" className="w-full max-w-lg rounded-3xl border-2 border-slate-200 bg-white p-7 shadow-2xl">
            <h2 id="reset-confirm-title" className="mb-3 text-2xl font-bold text-calm-900">{t(UI.resetConfirmationTitle, lang)}</h2>
            <p className="mb-6 text-lg text-slate-700">{t(UI.resetConfirmationBody, lang)}</p>
            <div className="flex flex-wrap justify-end gap-3">
              <button onClick={() => setResetConfirmOpen(false)} className="min-h-[56px] rounded-xl border-2 border-slate-300 bg-white px-5 text-lg font-semibold">{t(UI.cancel, lang)}</button>
              <button onClick={performReset} className="min-h-[56px] rounded-xl bg-rose-700 px-5 text-lg font-semibold text-white">{t(UI.confirmReset, lang)}</button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}

function HomeScreen({ lang, buttons, onActivate }: { lang: Lang; buttons: CaregiverButton[]; onActivate: (button: CaregiverButton) => void }) {
  return <ButtonList lang={lang} title={t(UI.whatToTell, lang)} buttons={buttons} onActivate={onActivate} />;
}

function MenuScreen({ lang, button, buttons, onActivate }: { lang: Lang; button?: CaregiverButton; buttons: CaregiverButton[]; onActivate: (button: CaregiverButton) => void }) {
  return <ButtonList lang={lang} title={button ? t(button.label, lang) : t(UI.standard, lang)} buttons={buttons} onActivate={onActivate} />;
}

function ButtonList({ lang, title, buttons, onActivate }: { lang: Lang; title: string; buttons: CaregiverButton[]; onActivate: (button: CaregiverButton) => void }) {
  const [page, setPage] = useState(0);
  const pageSize = 4;
  const pageCount = Math.max(1, Math.ceil(buttons.length / pageSize));
  const visible = buttons.slice(page * pageSize, (page + 1) * pageSize);
  useEffect(() => setPage((current) => Math.min(current, pageCount - 1)), [pageCount]);

  return (
    <div>
      <h2 className="patient-screen-title text-3xl md:text-4xl font-bold text-calm-900 mb-6">{title}</h2>
      {visible.length === 0 ? (
        <p className="rounded-2xl border border-slate-200 bg-white p-6 text-lg text-slate-600">{t(UI.noButtons, lang)}</p>
      ) : (
        <div className="grid grid-cols-2 gap-5">
          {visible.map((button) => {
            const category = button.categoryId && CATEGORIES.find((item) => item.id === button.categoryId);
            const Icon = category ? ICONS[category.icon] ?? MessageCircleMore
              : button.action === 'question' ? Mic : MessageCircleMore;
            return (
              <button key={button.id} onClick={() => onActivate(button)}
                className={`patient-choice min-h-[clamp(5rem,24vh,11.25rem)] rounded-3xl border-2 p-5 md:p-8 text-left shadow-sm hover:shadow-md transition-shadow flex flex-col justify-between ${category?.color ?? 'border-calm-300 bg-white text-calm-900'}`}>
                <Icon size={44} />
                <div className="text-2xl md:text-3xl font-bold leading-snug">{t(button.label, lang)}</div>
              </button>
            );
          })}
        </div>
      )}
      {pageCount > 1 && (
        <div className="patient-pagination mt-4 flex items-center justify-between gap-3">
          <button onClick={() => setPage((current) => Math.max(0, current - 1))} disabled={page === 0} className="min-h-[56px] rounded-xl border-2 border-slate-300 bg-white px-5 text-lg font-semibold disabled:opacity-40">
            {t(UI.previousPage, lang)}
          </button>
          <span className="text-slate-600">{page + 1} / {pageCount}</span>
          <button onClick={() => setPage((current) => Math.min(pageCount - 1, current + 1))} disabled={page >= pageCount - 1} className="min-h-[56px] rounded-xl border-2 border-slate-300 bg-white px-5 text-lg font-semibold disabled:opacity-40">
            {t(UI.nextPage, lang)}
          </button>
        </div>
      )}
    </div>
  );
}

function FlowScreen({ lang, categoryId, nodeId, suggestions, onSelect, onSelectSuggestion }: { lang: Lang; categoryId: CategoryId; nodeId: string; suggestions: Suggestion[]; onSelect: (optionId: string) => void; onSelectSuggestion: (label: string) => void }) {
  const cat = getCategory(categoryId);
  const node = getNode(nodeId);
  const existing = new Set(node.options.map((option) => t(option.label, lang).toLowerCase()));
  const choices = [
    ...node.options.map((option) => ({ kind: 'option' as const, option })),
    ...suggestions.filter((suggestion) => !existing.has(suggestion.label.toLowerCase()))
      .map((suggestion) => ({ kind: 'suggestion' as const, suggestion })),
  ];
  const [page, setPage] = useState(0);
  const pageSize = 4;
  const pageCount = Math.max(1, Math.ceil(choices.length / pageSize));
  const visible = choices.slice(page * pageSize, (page + 1) * pageSize);
  useEffect(() => setPage(0), [nodeId]);
  useEffect(() => setPage((current) => Math.min(current, pageCount - 1)), [pageCount]);

  return (
    <div>
      <div className="mb-3 text-slate-600 text-lg">{t(cat.label, lang)}</div>
      <h2 className="patient-screen-title text-3xl md:text-4xl font-bold text-calm-900 mb-6">{t(node.prompt, lang)}</h2>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
        {visible.map((choice) => choice.kind === 'option' ? (
          <button key={choice.option.id} onClick={() => onSelect(choice.option.id)}
            className="patient-choice min-h-[clamp(5rem,18vh,8.75rem)] rounded-3xl border-2 border-slate-300 bg-white p-6 text-left text-2xl md:text-3xl font-semibold text-calm-900 shadow-sm hover:border-calm-700 hover:shadow-md">
            {t(choice.option.label, lang)}
          </button>
        ) : (
          <button key={`ai-${choice.suggestion.label}`} onClick={() => onSelectSuggestion(choice.suggestion.label)}
            className="patient-choice min-h-[clamp(5rem,18vh,8.75rem)] rounded-3xl border-2 border-emerald-300 bg-emerald-50 p-6 text-left shadow-sm hover:border-emerald-600">
            <div className="text-xs uppercase tracking-wide text-emerald-700 mb-2 flex items-center gap-1"><Sparkles size={14} /> {t(UI.aiLabel, lang)}</div>
            <div className="text-2xl md:text-3xl font-semibold text-emerald-950">{choice.suggestion.label}</div>
          </button>
        ))}
      </div>
      {pageCount > 1 && (
        <div className="patient-pagination mt-4 flex items-center justify-between gap-3">
          <button onClick={() => setPage((current) => Math.max(0, current - 1))} disabled={page === 0} className="min-h-[56px] rounded-xl border-2 border-slate-300 bg-white px-5 text-lg font-semibold disabled:opacity-40">
            {t(UI.previousPage, lang)}
          </button>
          <span className="text-slate-600">{page + 1} / {pageCount}</span>
          <button onClick={() => setPage((current) => Math.min(pageCount - 1, current + 1))} disabled={page >= pageCount - 1} className="min-h-[56px] rounded-xl border-2 border-slate-300 bg-white px-5 text-lg font-semibold disabled:opacity-40">
            {t(UI.nextPage, lang)}
          </button>
        </div>
      )}
    </div>
  );
}

function ClarifyScreen({ lang, message, suggestions, onEndorse, onSendAsIs }: { lang: Lang; message: string; suggestions: Suggestion[]; onEndorse: (label: string) => void; onSendAsIs: () => void }) {
  return (
    <div>
      <div className="patient-message-card bg-white rounded-3xl border border-slate-200 p-6 mb-5">
        <div className="text-slate-600 text-lg mb-2">{t(UI.messageForFamily, lang)}</div>
        <p className="text-2xl font-semibold text-calm-900 leading-relaxed">{message}</p>
      </div>
      <div className="flex items-center gap-2 font-semibold text-slate-800 mb-1"><Sparkles size={20} /> {t(UI.clarifyTitle, lang)}</div>
      <p className="text-slate-600 mb-5">{t(UI.clarifyIntro, lang)}</p>
      <div className="grid sm:grid-cols-2 gap-4">
        {suggestions.slice(0, 3).map((s, i) => (
          <button key={i} onClick={() => onEndorse(s.label)}
            className="patient-choice min-h-[clamp(5rem,15vh,7.5rem)] rounded-3xl border-2 border-emerald-300 bg-emerald-50 p-5 text-left hover:border-emerald-600 shadow-sm">
            <div className="text-xs uppercase tracking-wide text-emerald-700 mb-2 flex items-center gap-1"><Sparkles size={14} /> {t(UI.aiLabel, lang)}</div>
            <div className="text-2xl font-semibold text-emerald-950">{s.label}</div>
            {s.reason && <div className="text-sm text-emerald-800 mt-2">{s.reason}</div>}
          </button>
        ))}
      </div>
      <button onClick={onSendAsIs} className="patient-regenerate mt-3 w-full min-h-[clamp(3.5rem,12vh,6rem)] rounded-2xl bg-white text-slate-800 text-xl font-semibold border-2 border-slate-300 flex items-center justify-center gap-3">
        <XCircle size={26} /> {t(UI.clarifySendAsIs, lang)}
      </button>
      <p className="text-sm text-slate-600 mt-4">{t(UI.clarifyBasedOn, lang)}</p>
    </div>
  );
}

function QuestionCaptureScreen({ lang, value, recording, transcribing, error, inputRef, onChange, onStart, onStop, onTypeInstead, onContinue }: {
  lang: Lang;
  value: string;
  recording: boolean;
  transcribing: boolean;
  error: string | null;
  inputRef: RefObject<HTMLTextAreaElement>;
  onChange: (v: string) => void;
  onStart: () => void;
  onStop: () => void;
  onTypeInstead: () => void;
  onContinue: () => void;
}) {
  const mic = isMicAvailable();
  return (
    <div className="patient-question-card max-w-4xl mx-auto bg-white rounded-3xl border border-slate-200 p-6 shadow-sm">
      <h2 className="patient-screen-title text-3xl md:text-4xl font-bold text-calm-900 mb-2">{t(UI.questionTitle, lang)}</h2>
      <p className="patient-question-intro text-slate-600 mb-6">{t(UI.questionIntro, lang)}</p>

      {error && (
        <div className="rounded-2xl border border-amber-300 bg-amber-50 text-amber-900 px-4 py-3 mb-5 text-base">{error}</div>
      )}

      <div className="patient-question-controls grid sm:grid-cols-2 gap-4 mb-6">
        {!mic.ok && (
          <div className="text-sm text-amber-800 sm:col-span-2">{t(mic.reason === 'insecure' ? UI.micInsecure : UI.micUnsupported, lang)}</div>
        )}
        <button onClick={recording ? onStop : onStart} disabled={transcribing || !mic.ok}
          className={`min-h-[clamp(3.5rem,13vh,6.875rem)] rounded-2xl border-2 text-xl font-bold flex items-center justify-center gap-3 ${recording ? 'bg-rose-600 text-white border-rose-700' : mic.ok ? 'bg-calm-800 text-white border-calm-800' : 'bg-slate-100 text-slate-400 border-slate-200'}`}>
          {recording ? <><Square size={26} /> {t(UI.stopListening, lang)}</> : <><Mic size={28} /> {t(UI.listen, lang)}</>}
        </button>
        <button onClick={onTypeInstead} className="min-h-[clamp(3.5rem,13vh,6.875rem)] rounded-2xl bg-white text-slate-800 border-2 border-slate-300 text-xl font-bold flex items-center justify-center gap-3">
          <Keyboard size={26} /> {t(UI.typeInstead, lang)}
        </button>
      </div>
      {(recording || transcribing) && (
        <div className="flex items-center gap-2 text-lg text-slate-700 mb-4">
          <Loader2 size={20} className="animate-spin" />
          {transcribing ? t(UI.transcribing, lang) : t(UI.listening, lang)}
        </div>
      )}

      <label className="block text-sm font-semibold text-slate-600 mb-2">{t(UI.questionLabel, lang)}</label>
      <textarea ref={inputRef} value={value} onChange={(e) => onChange(e.target.value)} rows={2} placeholder={t(UI.questionPlaceholder, lang)}
        className="patient-question-input w-full rounded-2xl border-2 border-slate-300 p-3 text-2xl font-medium text-calm-900 mb-3" />
      <button onClick={onContinue} disabled={value.trim().length < 2}
        className={`patient-regenerate w-full min-h-[clamp(3.5rem,12vh,6rem)] rounded-2xl text-2xl font-bold flex items-center justify-center gap-3 ${value.trim().length >= 2 ? 'bg-emerald-700 text-white border-2 border-emerald-800' : 'bg-slate-100 text-slate-400 border-2 border-slate-200'}`}>
        {t(UI.continue, lang)}
      </button>
    </div>
  );
}

function QuestionAnswersScreen({ lang, question, options, aiUnavailable, onPick, onRegenerate }: { lang: Lang; question: string; options: AnswerOption[]; aiUnavailable: boolean; onPick: (label: string) => void; onRegenerate: () => void }) {
  return (
    <div>
      <div className="patient-message-card bg-white rounded-3xl border border-slate-200 p-5 mb-5">
        <div className="text-sm uppercase tracking-wide text-slate-500 mb-1">{t(UI.questionLabel, lang)}</div>
        <p className="text-xl font-semibold text-calm-900">“{question}”</p>
      </div>
      <h2 className="patient-screen-title text-3xl font-bold text-calm-900 mb-1">{t(UI.answerOptionsTitle, lang)}</h2>
      <p className="patient-question-intro text-slate-600 mb-5">{t(UI.answerOptionsIntro, lang)}</p>
      <div className="patient-answer-options grid sm:grid-cols-2 gap-4 mb-4">
        {options.length === 0 && (
          <div className="col-span-full flex items-center gap-2 text-slate-600">
            <Loader2 size={20} className="animate-spin" /> {t(UI.regeneratingAnswers, lang)}
          </div>
        )}
        {options.map((o, i) => (
          <button key={`${o.label}-${i}`} onClick={() => onPick(o.label)}
            className={`patient-choice patient-answer-choice min-h-[clamp(4rem,15vh,8rem)] rounded-3xl border-2 p-5 text-left shadow-sm hover:shadow-md ${o.source === 'ai' ? 'border-emerald-300 bg-emerald-50 hover:border-emerald-600' : 'border-slate-300 bg-white hover:border-calm-700'}`}>
            {o.source === 'ai' && (
              <div className="mb-2 flex items-center gap-1 text-xs uppercase tracking-wide text-emerald-700"><Sparkles size={14} /> {t(UI.aiAnswerLabel, lang)}</div>
            )}
            <div className="text-2xl font-semibold text-calm-900">{o.label}</div>
          </button>
        ))}
        {!aiUnavailable && (
          <button onClick={onRegenerate} disabled={options.length === 0}
            className="patient-choice patient-answer-choice min-h-[clamp(4rem,15vh,8rem)] rounded-3xl border-2 border-calm-300 bg-calm-100 text-calm-900 text-xl font-bold flex items-center justify-center gap-3 disabled:opacity-60">
            {options.length === 0 ? <Loader2 size={24} className="animate-spin" /> : <RefreshCw size={24} />}
            {options.length === 0 ? t(UI.regeneratingAnswers, lang) : t(UI.otherAnswer, lang)}
          </button>
        )}
      </div>
      {aiUnavailable && <p role="status" className="mt-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2 text-sm text-amber-900">{t(UI.aiUnavailable, lang)}</p>}
    </div>
  );
}

function ConfirmScreen({ lang, message, onConfirm, onEdit }: { lang: Lang; message: string; onConfirm: () => void; onEdit: () => void }) {
  return (
    <div className="patient-confirm-card max-w-4xl mx-auto">
      <div className="bg-white rounded-3xl border-2 border-slate-200 p-8 shadow-sm">
        <h2 className="patient-screen-title text-3xl md:text-4xl font-bold text-calm-900 mb-6">{t(UI.confirmTitle, lang)}</h2>
        <div className="patient-message-card rounded-2xl p-6 border-2 bg-calm-50 border-calm-100 mb-6">
          <div className="text-sm uppercase tracking-wide text-slate-500 mb-2">{t(UI.messageForFamily, lang)}</div>
          <p className="text-3xl md:text-4xl leading-relaxed text-calm-900 font-semibold">{message}</p>
        </div>
        <div className="grid sm:grid-cols-2 gap-4">
          <button onClick={onConfirm} className="patient-choice min-h-[clamp(3.5rem,13vh,6.875rem)] rounded-2xl bg-emerald-700 text-white text-2xl font-bold border-2 border-emerald-800 flex items-center justify-center gap-3">
            <CheckCircle2 size={32} /> {t(UI.confirmSend, lang)}
          </button>
          <button onClick={onEdit} className="patient-choice min-h-[clamp(3.5rem,13vh,6.875rem)] rounded-2xl bg-white text-slate-800 text-2xl font-bold border-2 border-slate-300 flex items-center justify-center gap-3">
            <XCircle size={32} /> {t(UI.confirmEdit, lang)}
          </button>
        </div>
      </div>
    </div>
  );
}

function DoneScreen({ lang, record, speechOn, ttsSupported, onHome, onRepeat }: { lang: Lang; record: MessageRecord; speechOn: boolean; ttsSupported: boolean; onHome: () => void; onRepeat: () => void }) {
  return (
    <div className="max-w-3xl mx-auto">
      <div className="patient-done-card rounded-3xl border-2 bg-emerald-50 border-emerald-300 p-8">
        <div className="flex items-center gap-3 mb-4">
          <CheckCircle2 size={36} className="text-emerald-700" />
          <h2 className="text-3xl font-bold text-calm-900">{t(UI.confirmedMessage, lang)}</h2>
        </div>
        <div className="patient-message-card bg-white rounded-2xl border border-slate-200 p-6 mb-6">
          <div className="text-sm uppercase tracking-wide text-slate-500 mb-2">{t(UI.messageForFamily, lang)}</div>
          <p className="text-3xl md:text-4xl text-calm-900 font-semibold leading-relaxed">{record.message}</p>
        </div>
        <div className="flex flex-wrap gap-3">
          <button onClick={onHome} className="patient-choice px-6 py-4 rounded-2xl bg-calm-800 text-white text-xl font-semibold">{t(UI.home, lang)}</button>
          {speechOn && ttsSupported && (
            <button onClick={onRepeat} className="patient-choice px-6 py-4 rounded-2xl bg-white border-2 border-emerald-300 text-emerald-900 text-xl font-semibold flex items-center gap-2">
              <Volume2 size={22} /> {t(UI.repeat, lang)}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function CustomizeScreen({ lang, buttons, setButtons, onDone }: { lang: Lang; buttons: CaregiverButton[]; setButtons: (buttons: CaregiverButton[]) => void; onDone: () => void }) {
  const [parentId, setParentId] = useState('');
  const [newKind, setNewKind] = useState<'message' | 'menu'>('message');
  const [newLabel, setNewLabel] = useState('');
  const [newMessage, setNewMessage] = useState('');

  function updateButton(id: string, field: 'label' | 'message', value: string) {
    setButtons(buttons.map((button) => {
      if (button.id !== id) return button;
      const localized = { ...(button[field] ?? button.label), [lang]: value };
      if (!button.builtIn) {
        localized.en = value;
        localized.nl = value;
        localized.sv = value;
      }
      return { ...button, [field]: localized };
    }));
  }

  function toggleHidden(id: string) {
    setButtons(buttons.map((button) => button.id === id ? { ...button, hidden: !button.hidden } : button));
  }

  function removeButton(button: CaregiverButton) {
    if (!window.confirm(t(UI.confirmDeleteButton, lang))) return;
    const removeIds = new Set<string>([button.id]);
    let added = true;
    while (added) {
      added = false;
      for (const candidate of buttons) {
        if (candidate.parentId && removeIds.has(candidate.parentId) && !removeIds.has(candidate.id)) {
          removeIds.add(candidate.id);
          added = true;
        }
      }
    }
    setButtons(buttons.filter((candidate) => !removeIds.has(candidate.id)));
  }

  function addButton() {
    const text = newLabel.trim();
    if (!text) return;
    const parent = buttons.find((button) => button.id === parentId);
    const id = `custom:${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const isMenu = newKind === 'menu' && (!parent || parent.action === 'menu');
    const action = isMenu ? 'menu' : parent?.action === 'category' ? 'option' : 'message';
    const localizedLabel = { en: text, nl: text, sv: text };
    const localizedMessage = { en: newMessage.trim() || text, nl: newMessage.trim() || text, sv: newMessage.trim() || text };
    setButtons([...buttons, {
      id,
      parentId: parentId || null,
      action,
      label: localizedLabel,
      message: isMenu ? undefined : localizedMessage,
      categoryId: parent?.action === 'category' ? parent.categoryId : undefined,
      optionId: action === 'option' ? id : undefined,
      builtIn: false,
      hidden: false,
    }]);
    setNewLabel('');
    setNewMessage('');
  }

  function renderButton(button: CaregiverButton, depth = 0): ReactNode {
    const siblings = buttons.filter((candidate) => candidate.parentId === button.parentId);
    const siblingIndex = siblings.findIndex((candidate) => candidate.id === button.id);
    const children = childrenOf(buttons, button.id, true);
    return (
      <div key={button.id}>
        <div className="rounded-xl border border-slate-200 bg-white p-3 mb-2" style={{ marginLeft: `${depth * 16}px` }}>
          <div className="flex flex-wrap items-center gap-2">
            <input aria-label={t(UI.buttonText, lang)} value={button.label[lang]} onChange={(event) => updateButton(button.id, 'label', event.target.value)} className="min-w-[160px] flex-1 rounded-lg border border-slate-300 p-2 font-semibold" />
            {button.message && (
              <input aria-label={t(UI.messageText, lang)} value={button.message[lang]} onChange={(event) => updateButton(button.id, 'message', event.target.value)} className="min-w-[180px] flex-1 rounded-lg border border-slate-300 p-2" />
            )}
            <button aria-label={t(UI.previousPage, lang)} title={t(UI.previousPage, lang)} disabled={siblingIndex === 0} onClick={() => setButtons(moveButton(buttons, button.id, -1))} className="rounded-lg border border-slate-300 px-3 py-2 disabled:opacity-40">↑</button>
            <button aria-label={t(UI.nextPage, lang)} title={t(UI.nextPage, lang)} disabled={siblingIndex === siblings.length - 1} onClick={() => setButtons(moveButton(buttons, button.id, 1))} className="rounded-lg border border-slate-300 px-3 py-2 disabled:opacity-40">↓</button>
            <button onClick={() => toggleHidden(button.id)} className="rounded-lg border border-slate-300 px-3 py-2">
              {button.hidden ? t(UI.show, lang) : t(UI.hide, lang)}
            </button>
            {!button.builtIn && (
              <button onClick={() => removeButton(button)} title={t(UI.remove, lang)} className="rounded-lg border border-rose-300 px-3 py-2 text-rose-800">
                <Trash2 size={18} />
              </button>
            )}
          </div>
          <div className="mt-1 text-xs text-slate-500">{button.builtIn ? t(UI.standard, lang) : t(UI.customButtons, lang)}</div>
        </div>
        {children.map((child) => renderButton(child, depth + 1))}
      </div>
    );
  }

  const parentOptions = buttons.filter((button) => button.action === 'menu' || button.action === 'category');
  return (
    <div className="grid lg:grid-cols-2 gap-6">
      <section className="bg-white rounded-3xl border border-slate-200 p-6">
        <h2 className="text-3xl font-bold text-calm-900 mb-2">{t(UI.customizeTitle, lang)}</h2>
        <p className="text-slate-600 mb-6">{t(UI.customizeIntro, lang)}</p>
        <div className="max-h-[65vh] overflow-y-auto pr-2">
          {childrenOf(buttons, null, true).map((button) => renderButton(button))}
        </div>
        <button onClick={onDone} className="mt-5 px-6 py-4 rounded-2xl bg-calm-800 text-white text-xl font-semibold">{t(UI.done, lang)}</button>
      </section>

      <section className="bg-white rounded-3xl border border-slate-200 p-6">
        <h3 className="text-2xl font-bold text-calm-900 mb-4">{t(UI.addButton, lang)}</h3>
        <label className="block text-sm font-medium text-slate-700 mb-1">{t(UI.topLevelButton, lang)}</label>
        <select value={parentId} onChange={(event) => setParentId(event.target.value)} className="w-full rounded-xl border-2 border-slate-300 p-3 text-lg mb-4">
          <option value="">{t(UI.topLevelButton, lang)}</option>
          {parentOptions.map((button) => <option key={button.id} value={button.id}>{t(button.label, lang)}</option>)}
        </select>
        {(!parentId || buttons.find((button) => button.id === parentId)?.action === 'menu') && (
          <label className="flex items-center gap-2 mb-4 text-slate-700">
            <input type="checkbox" checked={newKind === 'menu'} onChange={(event) => setNewKind(event.target.checked ? 'menu' : 'message')} />
            {t(UI.subMenuButton, lang)}
          </label>
        )}
        <label className="block text-sm font-medium text-slate-700 mb-1">{t(UI.buttonText, lang)}</label>
        <input value={newLabel} onChange={(event) => setNewLabel(event.target.value)} className="w-full rounded-xl border-2 border-slate-300 p-3 text-lg mb-4" />
        {newKind !== 'menu' && (
          <>
            <label className="block text-sm font-medium text-slate-700 mb-1">{t(UI.messageText, lang)}</label>
            <input value={newMessage} onChange={(event) => setNewMessage(event.target.value)} className="w-full rounded-xl border-2 border-slate-300 p-3 text-lg mb-4" />
          </>
        )}
        <button onClick={addButton} disabled={!newLabel.trim()} className={`px-5 py-3 rounded-xl font-semibold flex items-center gap-2 ${newLabel.trim() ? 'bg-emerald-700 text-white' : 'bg-slate-100 text-slate-400'}`}>
          <Plus size={20} /> {t(parentId ? UI.addSubButton : UI.addButton, lang)}
        </button>
      </section>
    </div>
  );
}
