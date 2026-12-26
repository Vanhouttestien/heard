# Heard AI response schema

The backend validates all Ollama and local STT responses with Zod before returning them to the frontend. Invalid responses trigger a safe deterministic fallback (history-based suggestions / answer options / frequency-based ordering) and never block communication.

## POST /api/ai/suggestions

Request:
```json
{
  "lang": "en|nl|sv",
  "categoryId": "pain",
  "categoryLabel": "Pain or discomfort",
  "currentPrompt": "Where do you feel pain or discomfort?",
  "selectedLabels": ["Head"],
  "availableOptionLabels": ["Mild", "Moderate", "Severe"],
  "recentConfirmedMessages": ["Please sit me up."],
  "clarificationMode": true,
  "confirmedHistory": [{ "categoryLabel": "Comfort", "optionLabels": ["Sit me up", "Fix my pillow"] }],
  "categoryOptions": [{ "categoryId": "family", "categoryLabel": "Family", "optionLabels": ["Call my family"] }]
}
```

Response (validated):
```json
{
  "suggestions": [
    {
      "label": "Please come see me",
      "kind": "followup",
      "reason": "Ask your family to come",
      "category": "family"
    }
  ],
  "source": "ollama|fallback",
  "unavailable": false
}
```

Rules:
- `suggestions` max 6.
- Suggestions are optional helpers, never confirmed messages, never medical advice.
- On fallback, backend returns suggestions grounded in confirmed history and other categories.

## POST /api/ai/personalization

Request:
```json
{
  "lang": "en",
  "categoryIds": ["comfort","needs","family","feelings"],
  "history": [
    { "categoryId": "comfort", "optionIds": ["sit_up"], "confirmed": true }
  ]
}
```

Response (validated):
```json
{
  "orderedCategoryIds": ["comfort","needs","family","feelings"],
  "highlightedOptionIds": [],
  "rationale": "Order based on previously confirmed choices.",
  "source": "ollama|fallback"
}
```

Rules:
- Must contain all category IDs exactly once.
- Based only on confirmed history.
- Must not infer current need.
- On invalid AI output, server uses deterministic local fallback.

## POST /api/ai/transcribe

Request: raw audio body (`audio/webm`, `audio/mp4`, `audio/wav`, `audio/ogg`, `audio/mpeg`, max 6 MB) with `?lang=en|nl|sv`. Audio is forwarded to `STT_BASE_URL/audio/transcriptions` (default `http://127.0.0.1:9180/v1/audio/transcriptions`) as multipart `file` with `language`, `response_format=json`, `temperature=0`. Any local OpenAI-compatible server works (`scripts/stt-server.py` using faster-whisper, whisper.cpp `whisper-server`, or WhisperKit local server).

Response:
```json
{
  "text": "Do you want some water?",
  "source": "local-stt"
}
```

When the local STT service is unavailable or returns invalid data:
```json
{
  "text": "",
  "available": false,
  "reason": "fetch failed"
}
```
The UI then offers typed question input. Audio and question transcripts are never stored or logged.

## POST /api/ai/answer-options

Request:
```json
{
  "lang": "nl",
  "question": "Wil je water?",
  "fixedOptions": ["Ja", "Nee", "Niet zeker"],
  "confirmedHistory": [{ "categoryLabel": "Dagelijkse behoeften", "optionLabels": ["Water"] }],
  "categoryOptions": [{ "categoryId": "needs", "categoryLabel": "Dagelijkse behoeften", "optionLabels": ["Water", "Eten"] }],
  "customLabels": ["Sap"]
}
```

Response (validated):
```json
{
  "options": [
    { "label": "Ja, graag water", "reason": "Past bij de vraag", "source": "ai" },
    { "label": "Ja", "reason": "Standaardantwoord", "source": "fixed" },
    { "label": "Nee", "reason": "Standaardantwoord", "source": "fixed" },
    { "label": "Niet zeker", "reason": "Standaardantwoord", "source": "fixed" }
  ],
  "source": "ollama|fallback",
  "unavailable": false
}
```

Rules:
- AI proposes 2–4 short possibilities; fixed options are always included and duplicates removed (max 8).
- Never answer on the person's behalf, never give medical advice, never store the question.
- On Ollama failure, fallback uses fixed options plus confirmed/custom labels.
