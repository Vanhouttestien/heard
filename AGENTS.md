# AGENTS.md - Heard

## Project purpose
Heard is a simple, experimental tablet communication tool (NOT a medically validated product) for a person with very limited hand movement who cannot speak. The home screen has two large choices: Standard buttons and Conversational. Standard communication categories and their choices are editable in the Buttons settings, with no more than four choice buttons shown at once. Confirmed messages are read aloud by default. Family can speak a question into the tablet; a local/offline speech-to-text service transcribes it and a locally hosted Ollama model generates three answer possibilities that the person can regenerate, tap, and confirm. A nurse view can be added later if needed.

## Target users
- Primary: a person with limited movement / unable to speak, using a tablet in landscape to communicate with family.
- Family/caregivers read the confirmed message shown on the tablet.

## Technology stack
- Frontend: React, TypeScript, Vite, Tailwind CSS, Lucide icons.
- Backend: Node.js, TypeScript, Express, Zod.
- AI: Ollama local HTTP API, configurable model (default `qwen2.5:1.5b`).
- Storage: browser LocalStorage for confirmed choices/preferences only. No real patient database, no external DB. Question audio and question transcripts are never saved.

## Architecture (3 layers)
### A. Patient interface (`client/src/`)
- Renders exactly two large home choices (Standard buttons and Conversational). Patient screens show up to four communication choices at once and paginate larger groups. Screens fit tablet portrait and landscape viewports without page scrolling.
- Includes a separate Buttons page to edit, reorder, hide, restore, and add top-level or sub-buttons. Built-ins are never deleted, and custom deletion requires confirmation. Existing settings migrate locally.
- Caregiver-only language, size, Buttons, and Reset controls are behind a long press; Reset has an in-app confirmation.
- Uses browser `speechSynthesis` for read-aloud (toggle on by default) and `MediaRecorder` only to capture family questions locally; transcription happens on the local STT server.
- Must work fully without AI (typed question fallback, standard answer options). No typing required by the patient, no time limits.

### B. Communication engine (`client/src/engine/`)
- Deterministic state machine: current topic, available options, message construction, patient confirmation, endorsed AI clarification handling.
- AI must NEVER control this state machine directly. AI only provides optional suggestions/ordering.

### C. AI assistant (`server/src/ai/`)
- Backend-only Ollama client and local STT client. Browser never calls Ollama or the STT engine directly.
- Responsibilities: suggest follow-up/clarification options, generate exactly three answer possibilities for a family question (affirmative, negative, and uncertain), personalize category order, learn from confirmed communication patterns.
- `stt.ts` forwards recorded audio to a local OpenAI-compatible `/v1/audio/transcriptions` service and validates the transcript; no audio is logged or stored.
- AI must NEVER make medical decisions or confirm messages on behalf of the person.

## Communication engine responsibilities
- Owns navigation state and confirmation gating.
- Builds a clear, human-readable message from explicit selections.
- Records only CONFIRMED selections into history (never AI suggestions).

## Ollama integration
Env vars (see `.env.example`): `OLLAMA_BASE_URL` (default http://localhost:11434), `OLLAMA_MODEL` (default qwen2.5:1.5b), `OLLAMA_TIMEOUT_MS` (default 45000), `STT_BASE_URL` (default http://127.0.0.1:9180/v1), `STT_TIMEOUT_MS` (default 45000), `STT_MODEL` (default whisper-1). Never hardcode address/model.
Endpoints (server):
- `GET /api/ai/status` - checks Ollama reachable + model available; returns status/model info.
- `POST /api/ai/suggestions` - input: current context + confirmed selections/history; asks Ollama for follow-up or clarification options; returns strict JSON.
- `POST /api/ai/personalization` - input: confirmed interaction history; suggests category ordering; must not infer current need. Used in MVP to adapt home button order.
- `POST /api/ai/transcribe` - raw local audio upload; forwards to local STT service with selected language; returns transcript or `{ available: false }` so the UI offers typed input.
- `POST /api/ai/answer-options` - input: family question + confirmed history/custom labels; returns exactly three distinct short possibilities (affirmative, negative, uncertain).
Uses Ollama chat endpoint with structured JSON output, low temperature, timeout. All AI responses validated with Zod before returning. On unreachable/invalid/timeout: safe deterministic fallback (history/custom options + fixed answers; frequency-based ordering) and a small "AI unavailable" indicator; predefined flows never block.

## AI safety rules
- Communication assistant only, not medical. No diagnosis, clinical interpretation, or medical advice.
- Never assume meaning; never turn a suggestion into a confirmed message.
- Only use explicitly selected info or stored confirmed history.
- For a family question, generate exactly three possibilities in the selected language, representing affirmative, negative, and uncertain answers; never answer on the person's behalf and never store the question or audio. An Other choice requests a new set.
- If unclear, suggest simple clarification questions. Never suggest silence means no.
- Never delay or replace communication with family/caregivers.
- Distinguish confirmed selections vs historical preferences vs AI-generated suggestions. AI must not silently update history.
- Return only responses matching the requested JSON schema.

## Accessibility requirements
- Tablet-first landscape. No more than four communication choices are shown at once; the home screen starts with two huge buttons. Use high contrast, generous spacing, calm/reassuring colors, minimal text, and simple icons.
- No typing required by the patient and no response deadline. Clear BACK/HOME, Yes/No-style confirmation, configurable post-navigation tap lockout (default 1 second), and optional hold-to-select.
- Microphone capture requires `localhost` or HTTPS (browser secure context).
- Works without AI and without network beyond local app; local STT and TTS use on-device/local resources, never cloud STT.

## Languages
- English, Dutch, Swedish. All predefined UI/questions/buttons translated. AI suggestions requested in the selected language.

## How to run
- From root: `npm run dev` (or `npm start`) installs dependencies if needed and runs backend, frontend, and local STT (if the venv exists and port 9180 is free); Ctrl+C stops only what it started (`scripts/dev.mjs`).
- Separately: `cd server && npm install && npm run dev` (port 3001); `cd client && npm install && npm run dev` (port 5173, proxies /api to server).
- Optional AI: run Ollama locally and `ollama pull qwen2.5:1.5b`.
- Optional local STT: run `scripts/stt-server.py` (faster-whisper, CPU, multilingual `base` model) on `127.0.0.1:9180`, or `whisper-server` (whisper.cpp) / WhisperKit with `--inference-path /v1/audio/transcriptions`; set `STT_BASE_URL` if different.

## How to test
- `npm test` (from root) - engine, AI schema validation, fallback behavior.
- `npm run build` (from root) - TypeScript + production build.
- Manual: run both, verify flows work with Ollama stopped (fallback) and with Ollama running (suggestions + adapted ordering).

## Conventions
- Keep simple, modular, easy to extend. No unnecessary complexity.
- Never commit secrets, API keys, credentials, or private information.
- Update this file when architecture or conventions change.
