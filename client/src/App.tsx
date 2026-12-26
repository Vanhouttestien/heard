import { useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import {
  ArrowLeft, Home, Languages, MessageCircleMore, RefreshCw,
  Sparkles, CheckCircle2, XCircle, SlidersHorizontal, Plus, Trash2,
  Mic, Square, Volume2, VolumeX, Keyboard, Loader2
} from 'lucide-react';
import { CATEGORIES, NODES, UI, t } from './data/flows';
import {
  applyEndorsedSuggestion, applySelection, buildMessage, clarificationCompose,
  createRecord, getCategory, getNode, selectionLabels, setCustomOptions, startCategory, type Selection
} from './engine/engine';
import { fetchAnswerOptions, fetchPersonalization, fetchSuggestions, fetchTranscribe } from './lib/api';
import { loadCustom, saveCustom, type CustomState } from './lib/custom';
import { cancelSpeech, isMicAvailable, isTtsSupported, speak, startRecording, type AudioRecorder } from './lib/speech';
import { loadLang, loadMessages, loadSpeech, loadStats, loadTextScale, recordConfirmed, resetDemo, saveLang, saveSpeech, saveTextScale } from './lib/storage';
import type { AnswerOption, CategoryId, Lang, MessageRecord, Suggestion } from './types';

type PatientScreen =
  | { name: 'home' }
  | { name: 'flow'; categoryId: CategoryId; nodeId: string; selections: Selection[] }
  | { name: 'clarify'; selections: Selection[]; message: string }
  | { name: 'question'; step: 'capture' | 'answers'; question: string; options: AnswerOption[] }
  | { name: 'confirm'; categoryId: CategoryId | 'other' | 'question'; selections: Selection[]; message: string; question?: string }
  | { name: 'done'; record: MessageRecord };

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
  const [screen, setScreen] = useState<PatientScreen>({ name: 'home' });
  const [messages, setMessages] = useState<MessageRecord[]>(loadMessages());
  const [custom, setCustom] = useState<CustomState>(loadCustom);
  const [learnedOrder, setLearnedOrder] = useState<string[]>(DEFAULT_ORDER);
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [stats, setStats] = useState(() => loadStats());
  const [questionInput, setQuestionInput] = useState('');
  const [recording, setRecording] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [sttError, setSttError] = useState<string | null>(null);
  const recorderRef = useRef<AudioRecorder | null>(null);
  const questionInputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => { saveLang(lang); }, [lang]);
  useEffect(() => { saveTextScale(textScale); }, [textScale]);
  useEffect(() => { saveSpeech(speechOn); }, [speechOn]);
  useEffect(() => { saveCustom(custom); setCustomOptions(custom.options); }, [custom]);
  useEffect(() => () => { recorderRef.current?.cancel(); cancelSpeech(); }, []);

  const ttsSupported = isTtsSupported();
  const visibleCategories = useMemo(() => {
    const hidden = new Set(custom.hiddenCategoryIds);
    const map = new Map(CATEGORIES.map((c) => [c.id, c]));
    const ordered = learnedOrder.map((id) => map.get(id as CategoryId)).filter((c): c is typeof CATEGORIES[number] => !!c && !hidden.has(c.id));
    for (const c of CATEGORIES) if (!learnedOrder.includes(c.id) && !hidden.has(c.id)) ordered.push(c);
    return ordered;
  }, [learnedOrder, custom.hiddenCategoryIds]);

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

  function handleReset() {
    resetDemo();
    setMessages([]);
    setStats(loadStats());
    setCustom({ hiddenCategoryIds: [], options: [] });
    setLearnedOrder(DEFAULT_ORDER);
    setSpeechOn(true);
    setQuestionInput('');
    goHome();
  }

  function openCategory(categoryId: CategoryId) {
    const s = startCategory(categoryId);
    setScreen({ name: 'flow', categoryId, nodeId: s.nodeId, selections: s.selections });
    setSuggestions([]);
  }

  function openSomethingElse() {
    const selections: Selection[] = [{
      nodeId: 'other.start',
      optionId: 'not_listed',
      inlineLabel: t(UI.somethingElse, lang),
      inlineCompose: t(UI.somethingElseMessage, lang),
      source: 'patient',
    }];
    setScreen({ name: 'clarify', selections, message: buildMessage('other', selections, lang) });
  }

  function openFamilyQuestion() {
    recorderRef.current?.cancel();
    recorderRef.current = null;
    setRecording(false);
    setTranscribing(false);
    setSttError(null);
    setQuestionInput('');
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
    setSttError(null);
    setScreen({ name: 'question', step: 'answers', question: q, options: [] });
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
    const categoryOptions = CATEGORIES.map((c) => {
      const customLabels = custom.options.filter((o) => o.categoryId === c.id).map((o) => o.label);
      return {
        categoryId: c.id,
        categoryLabel: t(c.label, language),
        optionLabels: [
          ...Object.values(NODES)
            .filter((node) => node.id.startsWith(`${c.id}.`))
            .flatMap((node) => node.options.map((o) => t(o.label, language))),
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
    }).then((res) => {
      if (cancelled) return;
      const options = res.options.length ? res.options : fallback;
      setScreen((prev) => prev.name === 'question' && prev.step === 'answers' && prev.question === questionStep
        ? { ...prev, options }
        : prev);
    }).catch(() => {
      if (cancelled) return;
      setScreen((prev) => prev.name === 'question' && prev.step === 'answers' && prev.question === questionStep
        ? { ...prev, options: fallback }
        : prev);
    });
    return () => { cancelled = true; };
  }, [questionStep, lang, messages, custom]);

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
    <div className="min-h-screen bg-calm-50 text-calm-900" style={{ fontSize: `${16 * textScale}px` }}>
      <header className="flex items-center justify-between gap-3 px-4 py-3 bg-white/80 border-b border-slate-200">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-calm-800 text-white flex items-center justify-center font-bold">H</div>
          <div>
            <div className="text-xl font-semibold text-calm-900 leading-tight">{t(UI.appName, lang)}</div>
            <div className="text-sm text-slate-600 hidden sm:block">{t(UI.tagline, lang)}</div>
          </div>
        </div>
        <div className="flex items-center gap-2 flex-wrap justify-end">
          <button onClick={() => setLang((l) => l === 'en' ? 'nl' : l === 'nl' ? 'sv' : 'en')} className="px-3 py-2 rounded-lg border border-slate-300 bg-white text-slate-800 text-sm flex items-center gap-2" title={t(UI.language, lang)}>
            <Languages size={18} /> {lang.toUpperCase()}
          </button>
          <label className="text-sm text-slate-600 flex items-center gap-2">
            {t(UI.textSize, lang)}
            <input type="range" min={1} max={1.6} step={0.05} value={textScale} onChange={(e) => setTextScale(Number(e.target.value))} className="w-28" />
          </label>
          <button onClick={handleToggleSpeech} disabled={!ttsSupported} className={`px-3 py-2 rounded-lg border text-sm flex items-center gap-2 ${!ttsSupported ? 'bg-slate-100 border-slate-200 text-slate-400' : speechOn ? 'bg-emerald-50 border-emerald-300 text-emerald-900' : 'bg-white border-slate-300 text-slate-700'}`} title={ttsSupported ? (speechOn ? t(UI.speechOn, lang) : t(UI.speechOff, lang)) : t(UI.speechUnavailable, lang)}>
            {speechOn ? <Volume2 size={16} /> : <VolumeX size={16} />}
            <span className="hidden md:inline">{speechOn ? t(UI.speechOn, lang) : t(UI.speechOff, lang)}</span>
          </button>
          <button onClick={() => { setView(view === 'customize' ? 'patient' : 'customize'); setSuggestions([]); }} className={`px-3 py-2 rounded-lg border text-sm flex items-center gap-2 ${view === 'customize' ? 'bg-calm-800 text-white border-calm-800' : 'bg-white border-slate-300 text-slate-800'}`}>
            <SlidersHorizontal size={16} /> {t(UI.customize, lang)}
          </button>
          <button onClick={handleReset} className="px-3 py-2 rounded-lg border border-slate-300 bg-white text-slate-600 text-sm flex items-center gap-2" title={t(UI.reset, lang)}>
            <RefreshCw size={16} />
          </button>
        </div>
      </header>
      {!ttsSupported && (
        <div className="max-w-6xl mx-auto px-4 pt-2 text-sm text-amber-800">{t(UI.speechUnavailable, lang)}</div>
      )}

      <main className="max-w-6xl mx-auto p-4 md:p-6">
        {view === 'customize' ? (
          <CustomizeScreen lang={lang} custom={custom} setCustom={setCustom} onDone={goHome} />
        ) : (
          <>
            <div className="flex items-center justify-between gap-3 mb-5">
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

            {screen.name === 'home' && <HomeScreen lang={lang} categories={visibleCategories} onOpen={openCategory} onSomethingElse={openSomethingElse} onFamilyQuestion={openFamilyQuestion} />}
            {screen.name === 'flow' && <FlowScreen lang={lang} categoryId={screen.categoryId} nodeId={screen.nodeId} optionCounts={stats.optionCounts} suggestions={suggestions} onSelect={handleSelectOption} onSelectSuggestion={handleSelectSuggestion} />}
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
              <QuestionAnswersScreen lang={lang} question={screen.question} options={screen.options} onPick={handlePickAnswer} />
            )}
            {screen.name === 'confirm' && <ConfirmScreen lang={lang} message={screen.message} onConfirm={confirmMessage} onEdit={handleBack} />}
            {screen.name === 'done' && <DoneScreen lang={lang} record={screen.record} speechOn={speechOn} ttsSupported={ttsSupported} onHome={goHome} onRepeat={() => speak(screen.record.message, screen.record.lang)} />}
          </>
        )}
      </main>
    </div>
  );
}

function HomeScreen({ lang, categories, onOpen, onSomethingElse, onFamilyQuestion }: { lang: Lang; categories: typeof CATEGORIES; onOpen: (id: CategoryId) => void; onSomethingElse: () => void; onFamilyQuestion: () => void }) {
  return (
    <div>
      <h2 className="text-3xl md:text-4xl font-bold text-calm-900 mb-6">{t(UI.whatToTell, lang)}</h2>
      <div className="grid grid-cols-2 gap-5">
        {categories.map((c) => {
          const Icon = ICONS[c.icon] || MessageCircleMore;
          return (
            <button key={c.id} onClick={() => onOpen(c.id)}
              className={`min-h-[220px] rounded-3xl border-2 p-8 text-left shadow-sm hover:shadow-md transition-shadow flex flex-col justify-between ${c.color}`}>
              <Icon size={52} />
              <div className="text-3xl md:text-4xl font-bold leading-snug">{t(c.label, lang)}</div>
            </button>
          );
        })}
      </div>
      <button onClick={onFamilyQuestion} className="mt-5 w-full min-h-[110px] rounded-3xl border-2 border-calm-300 bg-calm-100 text-calm-900 p-6 text-left shadow-sm hover:border-calm-700 flex items-center gap-5">
        <Mic size={40} />
        <span className="text-2xl md:text-3xl font-bold">{t(UI.familyQuestion, lang)}</span>
      </button>
      <button onClick={onSomethingElse} className="mt-5 w-full min-h-[110px] rounded-3xl border-2 border-slate-300 bg-white text-calm-900 p-6 text-left shadow-sm hover:border-calm-700 flex items-center gap-5">
        <MessageCircleMore size={40} />
        <span className="text-2xl md:text-3xl font-bold">{t(UI.somethingElse, lang)}</span>
      </button>
    </div>
  );
}

function FlowScreen({ lang, categoryId, nodeId, optionCounts, suggestions, onSelect, onSelectSuggestion }: { lang: Lang; categoryId: CategoryId; nodeId: string; optionCounts: Record<string, number>; suggestions: Suggestion[]; onSelect: (optionId: string) => void; onSelectSuggestion: (label: string) => void }) {
  const cat = getCategory(categoryId);
  const node = getNode(nodeId);
  const options = [...node.options].sort((a, b) => (optionCounts[`${categoryId}:${b.id}`] || 0) - (optionCounts[`${categoryId}:${a.id}`] || 0));
  const existing = new Set(options.map((o) => t(o.label, lang).toLowerCase()));
  const aiButtons = suggestions
    .filter((s) => !existing.has(s.label.toLowerCase()))
    .slice(0, 2);

  return (
    <div>
      <div className="mb-3 text-slate-600 text-lg">{t(cat.label, lang)}</div>
      <h2 className="text-3xl md:text-4xl font-bold text-calm-900 mb-6">{t(node.prompt, lang)}</h2>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
        {options.map((o) => (
          <button key={o.id} onClick={() => onSelect(o.id)}
            className="min-h-[140px] rounded-3xl border-2 border-slate-300 bg-white p-6 text-left text-2xl md:text-3xl font-semibold text-calm-900 shadow-sm hover:border-calm-700 hover:shadow-md">
            {t(o.label, lang)}
          </button>
        ))}
        {aiButtons.map((s, i) => (
          <button key={`ai-${i}`} onClick={() => onSelectSuggestion(s.label)}
            className="min-h-[140px] rounded-3xl border-2 border-emerald-300 bg-emerald-50 p-6 text-left shadow-sm hover:border-emerald-600">
            <div className="text-xs uppercase tracking-wide text-emerald-700 mb-2 flex items-center gap-1"><Sparkles size={14} /> {t(UI.aiLabel, lang)}</div>
            <div className="text-2xl md:text-3xl font-semibold text-emerald-950">{s.label}</div>
          </button>
        ))}
      </div>
    </div>
  );
}

function ClarifyScreen({ lang, message, suggestions, onEndorse, onSendAsIs }: { lang: Lang; message: string; suggestions: Suggestion[]; onEndorse: (label: string) => void; onSendAsIs: () => void }) {
  return (
    <div>
      <div className="bg-white rounded-3xl border border-slate-200 p-6 mb-5">
        <div className="text-slate-600 text-lg mb-2">{t(UI.messageForFamily, lang)}</div>
        <p className="text-2xl font-semibold text-calm-900 leading-relaxed">{message}</p>
      </div>
      <div className="flex items-center gap-2 font-semibold text-slate-800 mb-1"><Sparkles size={20} /> {t(UI.clarifyTitle, lang)}</div>
      <p className="text-slate-600 mb-5">{t(UI.clarifyIntro, lang)}</p>
      <div className="grid sm:grid-cols-2 gap-4">
        {suggestions.map((s, i) => (
          <button key={i} onClick={() => onEndorse(s.label)}
            className="min-h-[120px] rounded-3xl border-2 border-emerald-300 bg-emerald-50 p-6 text-left hover:border-emerald-600 shadow-sm">
            <div className="text-xs uppercase tracking-wide text-emerald-700 mb-2 flex items-center gap-1"><Sparkles size={14} /> {t(UI.aiLabel, lang)}</div>
            <div className="text-2xl font-semibold text-emerald-950">{s.label}</div>
            {s.reason && <div className="text-sm text-emerald-800 mt-2">{s.reason}</div>}
          </button>
        ))}
      </div>
      <button onClick={onSendAsIs} className="mt-6 w-full min-h-[96px] rounded-2xl bg-white text-slate-800 text-xl font-semibold border-2 border-slate-300 flex items-center justify-center gap-3">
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
    <div className="max-w-4xl mx-auto bg-white rounded-3xl border border-slate-200 p-6 shadow-sm">
      <h2 className="text-3xl md:text-4xl font-bold text-calm-900 mb-2">{t(UI.questionTitle, lang)}</h2>
      <p className="text-slate-600 mb-6">{t(UI.questionIntro, lang)}</p>

      {error && (
        <div className="rounded-2xl border border-amber-300 bg-amber-50 text-amber-900 px-4 py-3 mb-5 text-base">{error}</div>
      )}

      <div className="grid sm:grid-cols-2 gap-4 mb-6">
        {!mic.ok && (
          <div className="text-sm text-amber-800 sm:col-span-2">{t(mic.reason === 'insecure' ? UI.micInsecure : UI.micUnsupported, lang)}</div>
        )}
        <button onClick={recording ? onStop : onStart} disabled={transcribing || !mic.ok}
          className={`min-h-[110px] rounded-2xl border-2 text-xl font-bold flex items-center justify-center gap-3 ${recording ? 'bg-rose-600 text-white border-rose-700' : mic.ok ? 'bg-calm-800 text-white border-calm-800' : 'bg-slate-100 text-slate-400 border-slate-200'}`}>
          {recording ? <><Square size={26} /> {t(UI.stopListening, lang)}</> : <><Mic size={28} /> {t(UI.listen, lang)}</>}
        </button>
        <button onClick={onTypeInstead} className="min-h-[110px] rounded-2xl bg-white text-slate-800 border-2 border-slate-300 text-xl font-bold flex items-center justify-center gap-3">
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
        className="w-full rounded-2xl border-2 border-slate-300 p-4 text-2xl font-medium text-calm-900 mb-5" />
      <button onClick={onContinue} disabled={value.trim().length < 2}
        className={`w-full min-h-[96px] rounded-2xl text-2xl font-bold flex items-center justify-center gap-3 ${value.trim().length >= 2 ? 'bg-emerald-700 text-white border-2 border-emerald-800' : 'bg-slate-100 text-slate-400 border-2 border-slate-200'}`}>
        {t(UI.continue, lang)}
      </button>
    </div>
  );
}

function QuestionAnswersScreen({ lang, question, options, onPick }: { lang: Lang; question: string; options: AnswerOption[]; onPick: (label: string) => void }) {
  return (
    <div>
      <div className="bg-white rounded-3xl border border-slate-200 p-5 mb-5">
        <div className="text-sm uppercase tracking-wide text-slate-500 mb-1">{t(UI.questionLabel, lang)}</div>
        <p className="text-xl font-semibold text-calm-900">“{question}”</p>
      </div>
      <h2 className="text-3xl font-bold text-calm-900 mb-1">{t(UI.answerOptionsTitle, lang)}</h2>
      <p className="text-slate-600 mb-5">{t(UI.answerOptionsIntro, lang)}</p>
      {options.length === 0 ? (
        <div className="flex items-center gap-2 text-slate-600"><Loader2 size={20} className="animate-spin" /> ...</div>
      ) : (
        <div className="grid sm:grid-cols-2 gap-4">
          {options.map((o, i) => (
            <button key={`${o.label}-${i}`} onClick={() => onPick(o.label)}
              className={`min-h-[130px] rounded-3xl border-2 p-6 text-left shadow-sm hover:shadow-md ${o.source === 'ai' ? 'border-emerald-300 bg-emerald-50 hover:border-emerald-600' : 'border-slate-300 bg-white hover:border-calm-700'}`}>
              {o.source === 'ai' && (
                <div className="text-xs uppercase tracking-wide text-emerald-700 mb-2 flex items-center gap-1"><Sparkles size={14} /> {t(UI.aiLabel, lang)}</div>
              )}
              <div className="text-2xl font-semibold text-calm-900">{o.label}</div>
              {o.reason && <div className="text-sm text-slate-600 mt-2">{o.reason}</div>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function ConfirmScreen({ lang, message, onConfirm, onEdit }: { lang: Lang; message: string; onConfirm: () => void; onEdit: () => void }) {
  return (
    <div className="max-w-4xl mx-auto">
      <div className="bg-white rounded-3xl border-2 border-slate-200 p-8 shadow-sm">
        <h2 className="text-3xl md:text-4xl font-bold text-calm-900 mb-6">{t(UI.confirmTitle, lang)}</h2>
        <div className="rounded-2xl p-6 border-2 bg-calm-50 border-calm-100 mb-6">
          <div className="text-sm uppercase tracking-wide text-slate-500 mb-2">{t(UI.messageForFamily, lang)}</div>
          <p className="text-3xl md:text-4xl leading-relaxed text-calm-900 font-semibold">{message}</p>
        </div>
        <div className="grid sm:grid-cols-2 gap-4">
          <button onClick={onConfirm} className="min-h-[110px] rounded-2xl bg-emerald-700 text-white text-2xl font-bold border-2 border-emerald-800 flex items-center justify-center gap-3">
            <CheckCircle2 size={32} /> {t(UI.confirmSend, lang)}
          </button>
          <button onClick={onEdit} className="min-h-[110px] rounded-2xl bg-white text-slate-800 text-2xl font-bold border-2 border-slate-300 flex items-center justify-center gap-3">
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
      <div className="rounded-3xl border-2 bg-emerald-50 border-emerald-300 p-8">
        <div className="flex items-center gap-3 mb-4">
          <CheckCircle2 size={36} className="text-emerald-700" />
          <h2 className="text-3xl font-bold text-calm-900">{t(UI.confirmedMessage, lang)}</h2>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-6 mb-6">
          <div className="text-sm uppercase tracking-wide text-slate-500 mb-2">{t(UI.messageForFamily, lang)}</div>
          <p className="text-3xl md:text-4xl text-calm-900 font-semibold leading-relaxed">{record.message}</p>
        </div>
        <div className="flex flex-wrap gap-3">
          <button onClick={onHome} className="px-6 py-4 rounded-2xl bg-calm-800 text-white text-xl font-semibold">{t(UI.home, lang)}</button>
          {speechOn && ttsSupported && (
            <button onClick={onRepeat} className="px-6 py-4 rounded-2xl bg-white border-2 border-emerald-300 text-emerald-900 text-xl font-semibold flex items-center gap-2">
              <Volume2 size={22} /> {t(UI.repeat, lang)}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function CustomizeScreen({ lang, custom, setCustom, onDone }: { lang: Lang; custom: CustomState; setCustom: (s: CustomState) => void; onDone: () => void }) {
  const [categoryId, setCategoryId] = useState<CategoryId>('comfort');
  const [label, setLabel] = useState('');
  const [message, setMessage] = useState('');

  function toggleCategory(id: CategoryId) {
    const hidden = custom.hiddenCategoryIds.includes(id)
      ? custom.hiddenCategoryIds.filter((x) => x !== id)
      : [...custom.hiddenCategoryIds, id];
    setCustom({ ...custom, hiddenCategoryIds: hidden });
  }

  function addOption() {
    const text = label.trim();
    if (!text) return;
    setCustom({
      ...custom,
      options: [...custom.options, {
        id: `custom_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        categoryId,
        label: text,
        message: message.trim() || text,
      }],
    });
    setLabel('');
    setMessage('');
  }

  function removeOption(id: string) {
    setCustom({ ...custom, options: custom.options.filter((o) => o.id !== id) });
  }

  return (
    <div className="grid lg:grid-cols-2 gap-6">
      <div className="bg-white rounded-3xl border border-slate-200 p-6">
        <h2 className="text-3xl font-bold text-calm-900 mb-2">{t(UI.customizeTitle, lang)}</h2>
        <p className="text-slate-600 mb-6">{t(UI.customizeIntro, lang)}</p>
        <div className="space-y-3 mb-8">
          {CATEGORIES.map((c) => {
            const hidden = custom.hiddenCategoryIds.includes(c.id);
            return (
              <div key={c.id} className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 p-4">
                <span className="text-xl font-semibold text-slate-800">{t(c.label, lang)}</span>
                <button onClick={() => toggleCategory(c.id)} className={`px-4 py-2 rounded-xl border text-base font-semibold ${hidden ? 'bg-slate-100 border-slate-300 text-slate-700' : 'bg-emerald-50 border-emerald-300 text-emerald-900'}`}>
                  {hidden ? t(UI.show, lang) : t(UI.hide, lang)}
                </button>
              </div>
            );
          })}
        </div>

        <h3 className="text-2xl font-bold text-calm-900 mb-3">{t(UI.addButton, lang)}</h3>
        <div className="flex flex-wrap gap-2 mb-4">
          {CATEGORIES.map((c) => (
            <button key={c.id} onClick={() => setCategoryId(c.id)} className={`px-4 py-2 rounded-xl border text-base font-semibold ${categoryId === c.id ? 'bg-calm-800 text-white border-calm-800' : 'bg-white border-slate-300 text-slate-700'}`}>
              {t(c.label, lang)}
            </button>
          ))}
        </div>
        <label className="block text-sm font-medium text-slate-700 mb-1">{t(UI.buttonText, lang)}</label>
        <input value={label} onChange={(e) => setLabel(e.target.value)} className="w-full rounded-xl border-2 border-slate-300 p-3 text-lg mb-4" />
        <label className="block text-sm font-medium text-slate-700 mb-1">{t(UI.messageText, lang)}</label>
        <input value={message} onChange={(e) => setMessage(e.target.value)} className="w-full rounded-xl border-2 border-slate-300 p-3 text-lg mb-4" />
        <button onClick={addOption} disabled={!label.trim()} className={`px-5 py-3 rounded-xl font-semibold flex items-center gap-2 ${label.trim() ? 'bg-emerald-700 text-white' : 'bg-slate-100 text-slate-400'}`}>
          <Plus size={20} /> {t(UI.save, lang)}
        </button>
      </div>

      <div className="bg-white rounded-3xl border border-slate-200 p-6">
        <h3 className="text-2xl font-bold text-calm-900 mb-4">{t(UI.customButtons, lang)}</h3>
        {custom.options.length === 0 ? (
          <p className="text-slate-600 mb-6">{t(UI.noCustomButtons, lang)}</p>
        ) : (
          <div className="space-y-3 mb-6">
            {custom.options.map((o) => (
              <div key={o.id} className="rounded-2xl border border-slate-200 p-4 flex items-start justify-between gap-3">
                <div>
                  <div className="text-xs text-slate-500 mb-1">{CATEGORIES.find((c) => c.id === o.categoryId)?.label[lang]}</div>
                  <div className="text-xl font-semibold text-slate-800">{o.label}</div>
                  <div className="text-sm text-slate-600">{o.message}</div>
                </div>
                <button onClick={() => removeOption(o.id)} className="px-3 py-2 rounded-xl border border-slate-300 text-slate-600 flex items-center gap-1 text-sm" title={t(UI.remove, lang)}>
                  <Trash2 size={16} /> {t(UI.remove, lang)}
                </button>
              </div>
            ))}
          </div>
        )}
        <button onClick={onDone} className="px-6 py-4 rounded-2xl bg-calm-800 text-white text-xl font-semibold">{t(UI.done, lang)}</button>
      </div>
    </div>
  );
}
