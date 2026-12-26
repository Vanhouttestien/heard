import type { CaregiverButton, CategoryDef, FlowNode, Lang, LocalizedString } from '../types';

export const UI: Record<string, LocalizedString> = {
  appName: { en: 'Heard', nl: 'Gehoord', sv: 'Hörd' },
  tagline: {
    en: 'Tap to tell your family what you need.',
    nl: 'Tik om uw familie te vertellen wat u nodig heeft.',
    sv: 'Tryck för att berätta för din familj vad du behöver.'
  },
  whatToTell: {
    en: 'What would you like to tell us?',
    nl: 'Wat wilt u ons vertellen?',
    sv: 'Vad vill du berätta för oss?'
  },
  standard: { en: 'Standard buttons', nl: 'Standaardknoppen', sv: 'Standardknappar' },
  conversational: { en: 'Conversational', nl: 'Gesprek', sv: 'Samtal' },
  back: { en: 'Back', nl: 'Terug', sv: 'Tillbaka' },
  home: { en: 'Home', nl: 'Start', sv: 'Hem' },
  confirmTitle: { en: 'Is this right?', nl: 'Klopt dit?', sv: 'Stämmer detta?' },
  confirmSend: { en: 'Yes, show this', nl: 'Ja, toon dit', sv: 'Ja, visa detta' },
  confirmEdit: { en: 'No, go back', nl: 'Nee, ga terug', sv: 'Nej, gå tillbaka' },
  somethingElse: {
    en: 'Something else',
    nl: 'Iets anders',
    sv: 'Något annat'
  },
  somethingElseMessage: {
    en: 'I need help with something else. Please come see me.',
    nl: 'Ik heb hulp nodig met iets anders. Komt u alstublieft even.',
    sv: 'Jag behöver hjälp med något annat. Snälla kom till mig.'
  },
  clarifyTitle: {
    en: 'Which of these comes closest?',
    nl: 'Wat komt hier het dichtst bij?',
    sv: 'Vilket av dessa stämmer bäst?'
  },
  clarifyIntro: {
    en: 'Based on your previous choices. Tap one only if it fits. Nothing is shown until you confirm.',
    nl: 'Gebaseerd op uw eerdere keuzes. Kies alleen als dit klopt. Er wordt niets getoond tot u bevestigt.',
    sv: 'Baserat på dina tidigare val. Välj bara om det stämmer. Inget visas förrän du bekräftar.'
  },
  clarifySendAsIs: {
    en: 'None of these - send as it is',
    nl: 'Geen van deze - verstuur zo',
    sv: 'Inget av dessa - skicka som det är'
  },
  clarifyBasedOn: {
    en: 'Suggestions are only possibilities. They are not your words until you choose them.',
    nl: 'Suggesties zijn alleen mogelijkheden. Ze zijn pas uw woorden als u ze kiest.',
    sv: 'Förslag är bara möjligheter. De blir dina ord först när du väljer dem.'
  },
  aiSuggestions: { en: 'Suggestions (optional)', nl: 'Suggesties (optioneel)', sv: 'Förslag (valfritt)' },
  aiLabel: { en: 'Suggestion (not chosen yet)', nl: 'Suggestie (nog niet gekozen)', sv: 'Förslag (inte valt än)' },
  aiAnswerLabel: { en: 'AI-generated answer', nl: 'AI-gegenereerd antwoord', sv: 'AI-genererat svar' },
  aiUnavailable: { en: 'AI unavailable - using standard options', nl: 'AI niet beschikbaar - standaardopties worden gebruikt', sv: 'AI inte tillgänglig - standardalternativ används' },
  aiConnection: { en: 'AI connection', nl: 'AI-verbinding', sv: 'AI-anslutning' },
  aiChecking: { en: 'Checking local AI...', nl: 'Lokale AI controleren...', sv: 'Kontrollerar lokal AI...' },
  aiStatusUnavailable: { en: 'Could not check AI status.', nl: 'AI-status kon niet worden gecontroleerd.', sv: 'Det gick inte att kontrollera AI-status.' },
  aiConnectedModel: { en: 'Connected model', nl: 'Verbonden model', sv: 'Ansluten modell' },
  aiModelMissing: { en: 'Ollama is connected, but this model is unavailable:', nl: 'Ollama is verbonden, maar dit model is niet beschikbaar:', sv: 'Ollama är ansluten, men den här modellen är inte tillgänglig:' },
  aiAvailableModels: { en: 'Available models:', nl: 'Beschikbare modellen:', sv: 'Tillgängliga modeller:' },
  aiHostUnavailable: { en: 'Ollama is not reachable at', nl: 'Ollama is niet bereikbaar op', sv: 'Ollama kan inte nås på' },
  answerGenerationError: { en: 'Answer generation error:', nl: 'Fout bij het genereren van antwoorden:', sv: 'Fel vid generering av svar:' },
  selected: { en: 'You chose', nl: 'U koos', sv: 'Du valde' },
  messageForFamily: { en: 'Message for family', nl: 'Bericht voor familie', sv: 'Meddelande till familjen' },
  confirmedMessage: { en: 'Your message is ready', nl: 'Uw bericht is klaar', sv: 'Ditt meddelande är klart' },
  language: { en: 'Language', nl: 'Taal', sv: 'Språk' },
  textSize: { en: 'Button size', nl: 'Knopgrootte', sv: 'Knappstorlek' },
  reset: { en: 'Reset', nl: 'Resetten', sv: 'Återställ' },
  caregiverSettings: { en: 'Caregiver settings', nl: 'Instellingen voor verzorgers', sv: 'Inställningar för vårdgivare' },
  caregiverSettingsHint: { en: 'Hold for caregiver settings', nl: 'Houd ingedrukt voor instellingen', sv: 'Håll ned för vårdarinställningar' },
  resetConfirmationTitle: { en: 'Reset this tablet?', nl: 'Deze tablet resetten?', sv: 'Återställa surfplattan?' },
  resetConfirmationBody: {
    en: 'This clears saved choices and button settings on this tablet.',
    nl: 'Dit verwijdert opgeslagen keuzes en knopinstellingen van deze tablet.',
    sv: 'Detta raderar sparade val och knappinställningar på surfplattan.',
  },
  confirmReset: { en: 'Yes, reset', nl: 'Ja, resetten', sv: 'Ja, återställ' },
  cancel: { en: 'Cancel', nl: 'Annuleren', sv: 'Avbryt' },
  tapDelay: { en: 'Tap delay after screen change', nl: 'Tikvertraging na schermwisseling', sv: 'Tryckfördröjning efter skärmbyte' },
  holdToSelect: { en: 'Hold a button to select', nl: 'Houd een knop ingedrukt om te kiezen', sv: 'Håll en knapp nedtryckt för att välja' },
  nothingSelected: { en: 'No saved choices yet.', nl: 'Nog geen opgeslagen keuzes.', sv: 'Inga sparade val ännu.' },
  adaptedOrder: {
    en: 'Button order is adapted to your previous choices.',
    nl: 'De volgorde van de knoppen is aangepast aan uw eerdere keuzes.',
    sv: 'Knapparnas ordning anpassas efter dina tidigare val.'
  },
  defaultOrder: {
    en: 'Standard order',
    nl: 'Standaardvolgorde',
    sv: 'Standardordning'
  },
  familyQuestion: { en: 'Family asks a question', nl: 'Familie stelt een vraag', sv: 'Familjen ställer en fråga' },
  questionTitle: { en: 'What did your family ask?', nl: 'Wat heeft uw familie gevraagd?', sv: 'Vad frågade din familj?' },
  questionIntro: {
    en: 'Family can speak to the tablet. Audio and the question are not saved.',
    nl: 'Familie kan tegen de tablet praten. Geluid en de vraag worden niet opgeslagen.',
    sv: 'Familjen kan tala till surfplattan. Ljud och frågan sparas inte.'
  },
  questionLabel: { en: 'Question from family', nl: 'Vraag van familie', sv: 'Fråga från familjen' },
  questionPlaceholder: {
    en: 'Type the question here',
    nl: 'Typ de vraag hier',
    sv: 'Skriv frågan här'
  },
  listen: { en: 'Listen', nl: 'Luisteren', sv: 'Lyssna' },
  stopListening: { en: 'Stop listening', nl: 'Stop met luisteren', sv: 'Sluta lyssna' },
  listening: { en: 'Listening...', nl: 'Luisteren...', sv: 'Lyssnar...' },
  transcribing: { en: 'Transcribing on this tablet...', nl: 'Omzetten op deze tablet...', sv: 'Transkriberar på denna surfplatta...' },
  continue: { en: 'Continue', nl: 'Verder', sv: 'Fortsätt' },
  previousPage: { en: 'Previous', nl: 'Vorige', sv: 'Föregående' },
  nextPage: { en: 'Next', nl: 'Volgende', sv: 'Nästa' },
  noButtons: { en: 'No buttons are available here.', nl: 'Hier zijn geen knoppen beschikbaar.', sv: 'Inga knappar är tillgängliga här.' },
  typeInstead: { en: 'Type the question instead', nl: 'Typ de vraag liever zelf', sv: 'Skriv frågan i stället' },
  micInsecure: {
    en: 'Microphone needs this app on localhost or HTTPS.',
    nl: 'De microfoon werkt alleen via localhost of HTTPS.',
    sv: 'Mikrofonen kräver localhost eller HTTPS.'
  },
  micUnsupported: {
    en: 'Recording is not available in this browser. You can type the question.',
    nl: 'Opnemen is niet beschikbaar in deze browser. U kunt de vraag typen.',
    sv: 'Inspelning är inte tillgänglig i denna webbläsare. Du kan skriva frågan.'
  },
  sttUnavailable: {
    en: 'Local speech-to-text is not available. Type the question instead.',
    nl: 'Lokale spraak-naar-tekst is niet beschikbaar. Typ de vraag in plaats daarvan.',
    sv: 'Lokal tal-till-text är inte tillgänglig. Skriv frågan i stället.'
  },
  answerOptionsTitle: { en: 'Pick an answer', nl: 'Kies een antwoord', sv: 'Välj ett svar' },
  answerOptionsIntro: {
    en: 'Tap only what fits. Nothing is shown until you confirm.',
    nl: 'Kies alleen wat klopt. Er wordt niets getoond tot u bevestigt.',
    sv: 'Välj bara det som stämmer. Inget visas förrän du bekräftar.'
  },
  yes: { en: 'Yes', nl: 'Ja', sv: 'Ja' },
  no: { en: 'No', nl: 'Nee', sv: 'Nej' },
  notSure: { en: 'Not sure', nl: 'Niet zeker', sv: 'Osäker' },
  otherAnswer: { en: 'Other', nl: 'Anders', sv: 'Annat' },
  regeneratingAnswers: { en: 'Generating answers...', nl: 'Antwoorden genereren...', sv: 'Skapar svar...' },
  questionCategoryLabel: { en: 'Family question', nl: 'Vraag van familie', sv: 'Familjefråga' },
  speechOn: { en: 'Speech on', nl: 'Voorlezen aan', sv: 'Uppläsning på' },
  speechOff: { en: 'Speech off', nl: 'Voorlezen uit', sv: 'Uppläsning av' },
  repeat: { en: 'Read again', nl: 'Opnieuw voorlezen', sv: 'Läs igen' },
  speechUnavailable: {
    en: 'Speech is not available on this browser.',
    nl: 'Voorlezen is niet beschikbaar in deze browser.',
    sv: 'Uppläsning är inte tillgänglig i denna webbläsare.'
  },
  customize: { en: 'Buttons', nl: 'Knoppen', sv: 'Knappar' },
  customizeTitle: { en: 'Choose your buttons', nl: 'Kies uw knoppen', sv: 'Välj dina knappar' },
  customizeIntro: {
    en: 'Edit, reorder, hide, restore, or add buttons. Built-in buttons are never deleted. Saved on this tablet.',
    nl: 'Bewerk, verplaats, verberg, herstel of voeg knoppen toe. Standaardknoppen worden nooit verwijderd. Opgeslagen op deze tablet.',
    sv: 'Redigera, ordna om, dölj, återställ eller lägg till knappar. Standardknappar tas aldrig bort. Sparat på denna surfplatta.'
  },
  editStandardButtons: { en: 'Edit standard buttons', nl: 'Standaardknoppen bewerken', sv: 'Redigera standardknappar' },
  hide: { en: 'Hide', nl: 'Verberg', sv: 'Dölj' },
  show: { en: 'Show', nl: 'Toon', sv: 'Visa' },
  addButton: { en: 'Add a button', nl: 'Voeg een knop toe', sv: 'Lägg till en knapp' },
  topLevelButton: { en: 'Top level', nl: 'Hoofdniveau', sv: 'Toppnivå' },
  subMenuButton: { en: 'Sub-menu', nl: 'Submenu', sv: 'Undermeny' },
  addSubButton: { en: 'Add sub-button', nl: 'Subknop toevoegen', sv: 'Lägg till underknapp' },
  buttonText: { en: 'Button text', nl: 'Knoptekst', sv: 'Knapptext' },
  messageText: { en: 'Message for family', nl: 'Bericht voor familie', sv: 'Meddelande till familjen' },
  save: { en: 'Save', nl: 'Opslaan', sv: 'Spara' },
  remove: { en: 'Remove', nl: 'Verwijder', sv: 'Ta bort' },
  confirmDeleteButton: {
    en: 'Delete this custom button and its sub-buttons?',
    nl: 'Deze aangepaste knop en de subknoppen verwijderen?',
    sv: 'Ta bort den här anpassade knappen och dess underknappar?',
  },
  customButtons: { en: 'Your own buttons', nl: 'Uw eigen knoppen', sv: 'Dina egna knappar' },
  noCustomButtons: { en: 'No custom buttons yet.', nl: 'Nog geen eigen knoppen.', sv: 'Inga egna knappar ännu.' },
  done: { en: 'Done', nl: 'Klaar', sv: 'Klart' },
};

export const CATEGORIES: CategoryDef[] = [
  { id: 'comfort', label: { en: 'Comfort', nl: 'Comfort', sv: 'Komfort' }, icon: 'BedDouble', color: 'bg-emerald-100 text-emerald-900 border-emerald-300', startNodeId: 'comfort.start' },
  { id: 'needs', label: { en: 'Everyday needs', nl: 'Dagelijkse behoeften', sv: 'Vardagsbehov' }, icon: 'CupSoda', color: 'bg-sky-100 text-sky-900 border-sky-300', startNodeId: 'needs.start' },
  { id: 'family', label: { en: 'Family', nl: 'Familie', sv: 'Familj' }, icon: 'Users', color: 'bg-amber-100 text-amber-900 border-amber-300', startNodeId: 'family.start' },
  { id: 'feelings', label: { en: 'How I feel', nl: 'Hoe ik me voel', sv: 'Hur jag mår' }, icon: 'Smile', color: 'bg-indigo-100 text-indigo-900 border-indigo-300', startNodeId: 'feelings.start' },
];

const n = (id: string, prompt: LocalizedString, options: FlowNode['options']): FlowNode => ({ id, prompt, options });

export const NODES: Record<string, FlowNode> = {
  'comfort.start': n('comfort.start', { en: 'What would make you more comfortable?', nl: 'Wat zou u comfortabeler maken?', sv: 'Vad skulle göra dig bekvämare?' }, [
    { id: 'sit_up', label: { en: 'Sit me up', nl: 'Zet me rechtop', sv: 'Sätt mig upp' }, compose: { en: 'Please sit me up.', nl: 'Zet me alstublieft rechtop.', sv: 'Snälla sätt mig upp.' } },
    { id: 'lie_down', label: { en: 'Lie me down', nl: 'Leg me neer', sv: 'Lägg mig ner' }, compose: { en: 'Please help me lie down.', nl: 'Help me alstublieft liggen.', sv: 'Snälla hjälp mig ligga ner.' } },
    { id: 'turn', label: { en: 'Turn me over', nl: 'Draai me om', sv: 'Vänd mig' }, compose: { en: 'Please turn me over.', nl: 'Draai me alstublieft om.', sv: 'Snälla vänd mig.' } },
    { id: 'pillow', label: { en: 'Fix my pillow', nl: 'Pas mijn kussen aan', sv: 'Justera min kudde' }, compose: { en: 'Please fix my pillow.', nl: 'Pas alstublieft mijn kussen aan.', sv: 'Snälla justera min kudde.' } },
  ]),

  'needs.start': n('needs.start', { en: 'What do you need?', nl: 'Wat heeft u nodig?', sv: 'Vad behöver du?' }, [
    { id: 'water', label: { en: 'Water', nl: 'Water', sv: 'Vatten' }, compose: { en: 'I would like some water, please.', nl: 'Ik wil graag wat water.', sv: 'Jag skulle vilja ha lite vatten, tack.' } },
    { id: 'food', label: { en: 'Food', nl: 'Eten', sv: 'Mat' }, compose: { en: 'I would like something to eat, please.', nl: 'Ik wil graag iets eten.', sv: 'Jag skulle vilja ha något att äta, tack.' } },
    { id: 'toilet', label: { en: 'Toilet', nl: 'Toilet', sv: 'Toalett' }, compose: { en: 'I need help with the toilet.', nl: 'Ik heb hulp nodig met het toilet.', sv: 'Jag behöver hjälp med toaletten.' } },
    { id: 'wash', label: { en: 'Wash / clean me', nl: 'Was / maak me schoon', sv: 'Tvätta / rengör mig' }, compose: { en: 'Please help me wash and get clean.', nl: 'Help me alstublieft om me te wassen.', sv: 'Snälla hjälp mig att tvätta mig.' } },
  ]),

  'family.start': n('family.start', { en: 'What would you like to tell your family?', nl: 'Wat wilt u uw familie vertellen?', sv: 'Vad vill du berätta för din familj?' }, [
    { id: 'call', label: { en: 'Call my family', nl: 'Bel mijn familie', sv: 'Ring min familj' }, compose: { en: 'Please call my family.', nl: 'Bel alstublieft mijn familie.', sv: 'Snälla ring min familj.' } },
    { id: 'come', label: { en: 'Come sit with me', nl: 'Kom bij me zitten', sv: 'Kom sitt med mig' }, compose: { en: 'Please come sit with me.', nl: 'Kom alstublieft bij me zitten.', sv: 'Snälla kom och sitt med mig.' } },
    { id: 'stay', label: { en: 'Please stay with me', nl: 'Blijf bij me', sv: 'Stanna hos mig' }, compose: { en: 'Please stay with me for a while.', nl: 'Blijf alstublieft even bij me.', sv: 'Snälla stanna hos mig en stund.' } },
    { id: 'rest', label: { en: 'I want to rest', nl: 'Ik wil even rusten', sv: 'Jag vill vila' }, compose: { en: 'I would like to rest now.', nl: 'Ik wil nu even rusten.', sv: 'Jag skulle vilja vila nu.' } },
  ]),

  'feelings.start': n('feelings.start', { en: 'How are you feeling?', nl: 'Hoe voelt u zich?', sv: 'Hur känner du dig?' }, [
    { id: 'scared', label: { en: 'I am scared', nl: 'Ik ben bang', sv: 'Jag är rädd' }, compose: { en: 'I feel scared.', nl: 'Ik ben bang.', sv: 'Jag känner mig rädd.' } },
    { id: 'sad', label: { en: 'I am sad', nl: 'Ik ben verdrietig', sv: 'Jag är ledsen' }, compose: { en: 'I feel sad.', nl: 'Ik ben verdrietig.', sv: 'Jag känner mig ledsen.' } },
    { id: 'lonely', label: { en: 'I feel lonely', nl: 'Ik voel me eenzaam', sv: 'Jag känner mig ensam' }, compose: { en: 'I feel lonely.', nl: 'Ik voel me eenzaam.', sv: 'Jag känner mig ensam.' } },
    { id: 'okay', label: { en: 'I am okay', nl: 'Het gaat wel', sv: 'Jag är okej' }, compose: { en: 'I am okay right now.', nl: 'Het gaat op dit moment wel.', sv: 'Jag är okej just nu.' } },
  ]),
};

export const DEFAULT_BUTTONS: CaregiverButton[] = [
  { id: 'home:standard', parentId: null, action: 'menu', label: UI.standard, builtIn: true, hidden: false },
  { id: 'home:conversational', parentId: null, action: 'menu', label: UI.conversational, builtIn: true, hidden: false },
  ...CATEGORIES.map((category): CaregiverButton => ({
    id: `category:${category.id}`,
    parentId: 'home:standard',
    action: 'category',
    label: category.label,
    categoryId: category.id,
    builtIn: true,
    hidden: false,
  })),
  {
    id: 'button:something-else',
    parentId: 'home:standard',
    action: 'other',
    label: UI.somethingElse,
    message: UI.somethingElseMessage,
    builtIn: true,
    hidden: false,
  },
  {
    id: 'button:family-question',
    parentId: 'home:conversational',
    action: 'question',
    label: UI.familyQuestion,
    builtIn: true,
    hidden: false,
  },
  ...CATEGORIES.flatMap((category) =>
    NODES[category.startNodeId].options.map((option): CaregiverButton => ({
      id: `option:${category.id}:${option.id}`,
      parentId: `category:${category.id}`,
      action: 'option',
      label: option.label,
      message: option.compose ?? option.label,
      categoryId: category.id,
      optionId: option.id,
      builtIn: true,
      hidden: false,
    })),
  ),
];

export function t(s: LocalizedString, lang: Lang): string { return s[lang]; }
