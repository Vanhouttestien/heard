import express from 'express';
import cors from 'cors';
import { config } from './config.js';
import { aiRouter } from './routes/ai.js';

const app = express();
app.use(cors({ origin: config.clientOrigin }));
app.use(express.json({ limit: '32kb' }));

app.get('/api/health', (_req, res) => res.json({ ok: true, name: 'heard-server' }));
app.use('/api/ai', aiRouter);

app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error(err);
  res.status(500).json({ error: 'internal_error' });
});

app.listen(config.port, () => {
  console.log(`Heard server listening on http://localhost:${config.port}`);
  console.log(`Ollama: ${config.ollamaBaseUrl} model=${config.ollamaModel}`);
});
