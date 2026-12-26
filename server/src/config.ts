import 'dotenv/config';

export const config = {
  port: Number(process.env.PORT || 3001),
  clientOrigin: process.env.CLIENT_ORIGIN || 'http://localhost:5173',
  ollamaBaseUrl: (process.env.OLLAMA_BASE_URL || 'http://localhost:11434').replace(/\/$/, ''),
  ollamaModel: process.env.OLLAMA_MODEL || 'qwen2.5:1.5b',
  ollamaTimeoutMs: Number(process.env.OLLAMA_TIMEOUT_MS || 45000),
  sttBaseUrl: (process.env.STT_BASE_URL || 'http://127.0.0.1:9180/v1').replace(/\/$/, ''),
  sttTimeoutMs: Number(process.env.STT_TIMEOUT_MS || 45000),
  sttModel: process.env.STT_MODEL || 'whisper-1',
};
