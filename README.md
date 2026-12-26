# Heard

Simple tablet communication tool for a person who cannot speak and has very limited hand movement.

## What it is
Heard is an experimental concept prototype (not medically validated) for communicating with family. The home screen starts with two large choices: Standard buttons and Conversational. Caregivers can edit, reorder, hide, restore, and add top-level and sub-buttons in the Buttons settings; built-ins are hidden rather than deleted. Existing custom buttons/settings migrate locally, and patient screens show no more than four communication choices at once, paginating larger button groups. Patient screens fit the tablet viewport in portrait and landscape without page scrolling. Confirmed messages are read aloud by default. Family can speak a question into the tablet; a local/offline speech-to-text service transcribes it and Ollama generates three answer possibilities (affirmative, negative, and uncertain) in the selected language. The person can choose one, confirm it, or select Other to generate a new set. No nurse dashboard in this MVP; that can be added later.

Caregiver controls (language, size, Buttons, Reset, and tap-safety settings) are revealed by pressing and holding the Heard icon. Reset requires confirmation in the app. A one-second tap lockout follows screen changes by default; caregivers can adjust or disable it and optionally require a button hold. There is no response deadline.

## Stack
- Frontend: React + TypeScript + Vite + Tailwind CSS + Lucide icons
- Backend: Node.js + TypeScript + Express + Zod
- AI: Ollama local HTTP API (default model `qwen2.5:1.5b`)
- Local/offline STT: `scripts/stt-server.py` (faster-whisper CPU) or whisper.cpp / WhisperKit (OpenAI-compatible `/v1/audio/transcriptions`)
- Speech output: browser `speechSynthesis` using on-device voices
- Storage: browser LocalStorage for confirmed choices/preferences only (question audio and transcripts are never saved)

## Project structure
- `client/` patient UI (two-choice home, standard buttons/Buttons settings, communication flows, AI-in-buttons suggestions, conversational question flow with three regeneratable answers, read-aloud toggle)
- `server/` API + Ollama integration + local STT proxy + validation
- `docs/` AI response schema
- `AGENTS.md` project guidance for coding agents

## Setup
1. Install dependencies:
   - `cd server && npm install`
   - `cd ../client && npm install`
2. Copy env:
   - `cp .env.example server/.env` (or set env vars in your shell)
3. (Optional) Start Ollama and pull model:
   - `ollama pull qwen2.5:1.5b`
   - `ollama serve` (if not already running)
4. (Optional) Set up local/offline speech-to-text for family questions (listens on `127.0.0.1:9180`); `npm run dev` auto-starts it from this venv if port 9180 is free:
   - faster-whisper (CPU, EN/NL/SV, used on Intel Macs):
     ```
     python3 -m venv ~/.local/share/heard-stt-venv
     ~/.local/share/heard-stt-venv/bin/pip install faster-whisper
     HF_HUB_DISABLE_XET=1 ~/.local/share/heard-stt-venv/bin/python scripts/stt-server.py
     ```
     The `base` multilingual model (~153 MB) downloads once into `~/.cache/huggingface`; `HF_HUB_DISABLE_XET=1` avoids Xet download stalls.
   - Alternative: whisper.cpp `whisper-server` with a multilingual model (`ggml-base.bin`), `--convert`, and `--inference-path /v1/audio/transcriptions`, or WhisperKit local server — both expose the same endpoint.
   - If using another host/port, set `STT_BASE_URL` in `server/.env`.

## Run
From the project root, one command runs everything:
- `npm run dev` (or `npm start`)

This installs dependencies if needed and starts the API (http://localhost:3001), UI (http://localhost:5173), and local STT (http://127.0.0.1:9180) if the venv above exists and port 9180 is free. Ctrl+C stops only the services started by `dev.mjs`.

Alternatively, in two terminals:
- `cd server && npm run dev`
- `cd client && npm run dev`

The app works without Ollama or local STT; AI and transcription features degrade gracefully to local fallbacks (typed question and standard answer options). Microphone access requires opening the app on `localhost` or over HTTPS.

## Test
- `npm test` (from root: engine, validation, fallback tests)
- `npm run build` (from root: typecheck/build)

## Safety notes
- No real patient database; LocalStorage only.
- AI suggestions and answer possibilities are never confirmed messages and never medical advice. Generated question answers offer affirmative, negative, and uncertain possibilities; the patient must choose and confirm one.
- Only choices the patient explicitly confirms are stored and used to adapt button order.
- Family question audio and question text stay transient; only the chosen confirmed answer is stored.
- Read-aloud uses on-device browser voices and can be turned off in the header.
