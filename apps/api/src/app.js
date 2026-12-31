import express from 'express';
import { createDatabase } from './infrastructure/database/client.js';
import { OllamaProvider } from './infrastructure/ai-providers/ollama.js';
import { localOrigins, errorHandler } from './middleware/http.js';
import { createRoutes } from './routes/index.js';

export function createApp({ db = createDatabase(), provider = new OllamaProvider() } = {}) {
  const app = express();
  app.disable('x-powered-by');
  app.use(localOrigins);
  app.use(express.json({ limit: '32kb' }));
  app.use('/api', createRoutes({ db, provider }));
  app.use((_req, res) => res.status(404).json({ error: { message: 'Not found.' } }));
  app.use(errorHandler);
  return app;
}
