import { config } from './config/index.js';
import { createDatabase } from './infrastructure/database/client.js';
import { createApp } from './app.js';
const db = createDatabase();
const server = createApp({ db }).listen(config.port, '127.0.0.1', () =>
  console.log(JSON.stringify({ event: 'api_started', port: config.port })));
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => server.close(async () => { await db.$disconnect(); process.exit(0); }));
}
