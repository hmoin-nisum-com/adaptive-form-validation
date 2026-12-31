import { ZodError } from 'zod';
import { AppError } from '../utils/errors.js';
import { AiUnavailableError } from '../infrastructure/ai-providers/ollama.js';

export function localOrigins(req, res, next) {
  const origin = req.get('origin');
  const allowed = new Set(['http://127.0.0.1:5173', 'http://localhost:5173', process.env.WEB_ORIGIN].filter(Boolean));
  if (origin && !allowed.has(origin)) return res.status(403).json({ error: { message: 'Origin not allowed.' } });
  if (origin) {
    res.set('Access-Control-Allow-Origin', origin);
    res.set('Vary', 'Origin');
    res.set('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.set('Access-Control-Allow-Headers', 'Content-Type');
  }
  res.set('X-Content-Type-Options', 'nosniff');
  if (req.method === 'OPTIONS') return res.sendStatus(204);
  if (req.method === 'POST' && !req.is('application/json')) return res.status(415).json({ error: { message: 'JSON is required.' } });
  next();
}
export function errorHandler(error, _req, res, _next) {
  let status = 500;
  let message = 'An internal error occurred.';
  if (error instanceof ZodError) { status = 400; message = 'Request does not match the required schema.'; }
  else if (error instanceof AppError) { status = error.status; message = error.message; }
  else if (error instanceof AiUnavailableError) { status = 503; message = error.message; }
  else if (error.type === 'entity.too.large') { status = 413; message = 'Request is too large.'; }
  else if (error.type === 'entity.parse.failed') { status = 400; message = 'Invalid JSON.'; }
  if (status === 500) console.error(JSON.stringify({ event: 'request_failed', category: 'internal' }));
  res.status(status).json({ error: { message } });
}
