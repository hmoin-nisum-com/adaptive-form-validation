import dotenv from 'dotenv';
import { fileURLToPath } from 'node:url';
dotenv.config({ path: fileURLToPath(new URL('../../../../.env', import.meta.url)), quiet: true });
process.env.DATABASE_URL ||= 'file:./dev.db';
export const config = {
  port: Number(process.env.API_PORT || 3001),
  ollamaUrl: process.env.OLLAMA_BASE_URL || 'http://127.0.0.1:11434',
  model: process.env.OLLAMA_MODEL || 'qwen3.5:4b',
  timeout: Number(process.env.AI_TIMEOUT_MS || 60000),
  threshold: Math.max(2, Number(process.env.PATTERN_THRESHOLD || 3)),
};
