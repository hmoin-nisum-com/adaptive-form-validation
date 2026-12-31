import '../src/config/index.js';
import { createRequire } from 'node:module';
import { spawnSync } from 'node:child_process';
import { existsSync, openSync, closeSync } from 'node:fs';
import { dirname, join, resolve, isAbsolute } from 'node:path';
import { fileURLToPath } from 'node:url';
const require = createRequire(import.meta.url);
const engines = dirname(require.resolve('@prisma/engines/package.json'));
if (process.platform === 'darwin' && process.arch === 'arm64') {
  const query = join(engines, 'libquery_engine-darwin-arm64.dylib.node');
  const schema = join(engines, 'schema-engine-darwin-arm64');
  if (existsSync(query)) process.env.PRISMA_QUERY_ENGINE_LIBRARY ||= query;
  if (existsSync(schema)) process.env.PRISMA_SCHEMA_ENGINE_BINARY ||= schema;
}
// Some macOS sandbox environments require the SQLite file to exist before migrate deploy.
if (process.argv[2] === 'migrate' && process.env.DATABASE_URL?.startsWith('file:')) {
  const file = process.env.DATABASE_URL.slice(5).split('?')[0];
  if (file && file !== ':memory:') {
    const path = isAbsolute(file) ? file : resolve(fileURLToPath(new URL('../prisma/', import.meta.url)), file);
    closeSync(openSync(path, 'a'));
  }
}
const result = spawnSync(process.execPath, [require.resolve('prisma/build/index.js'), ...process.argv.slice(2)], { stdio: 'inherit', cwd: new URL('..', import.meta.url) });
process.exit(result.status ?? 1);
