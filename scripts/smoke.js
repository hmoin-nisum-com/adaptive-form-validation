import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer } from 'node:net';
import { spawn, spawnSync } from 'node:child_process';

async function freePort() {
  const server = createServer();
  await new Promise((resolve, reject) => server.once('error', reject).listen(0, '127.0.0.1', resolve));
  const port = server.address().port;
  await new Promise(resolve => server.close(resolve));
  return port;
}
const directory = mkdtempSync(join(tmpdir(), 'ifv-smoke-'));
const children = [];
try {
  const apiPort = await freePort();
  const webPort = await freePort();
  const base = `http://127.0.0.1:${apiPort}/api`;
  const env = { ...process.env, DATABASE_URL: 'file:' + join(directory, 'smoke.db'), API_PORT: String(apiPort), VITE_API_URL: base };
  for (const args of [['apps/api/scripts/prisma.js', 'migrate', 'deploy'], ['apps/api/prisma/seed.js']]) {
    const result = spawnSync(process.execPath, args, { env, encoding: 'utf8' });
    if (result.status !== 0) throw new Error(result.stderr || result.stdout);
  }
  children.push(spawn(process.execPath, ['apps/api/src/server.js'], { env, stdio: 'ignore' }));
  children.push(spawn(process.execPath, ['../../node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', String(webPort), '--strictPort'], {
    cwd: 'apps/web', env, stdio: 'ignore',
  }));
  async function waitFor(url) {
    for (let i = 0; i < 100; i++) {
      try { const result = await fetch(url); if (result.ok) return result; } catch { /* Starting */ }
      await new Promise(resolve => setTimeout(resolve, 150));
    }
    throw new Error('Service did not start: ' + url);
  }
  await waitFor(base + '/health');
  const html = await (await waitFor(`http://127.0.0.1:${webPort}`)).text();
  if (!html.includes('src/app/main.jsx')) throw new Error('Frontend entry missing.');
  await waitFor(`http://127.0.0.1:${webPort}/src/app/main.jsx`);
  async function post(path, body) {
    const response = await fetch(base + path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    const json = await response.json();
    if (!response.ok) throw new Error(json.error?.message || 'Request failed.');
    return json.data;
  }
  const valid = { email: 'alex@example.com', phone: '+14155552671', username: 'alex_123',
    fullName: 'José O’Connor', postalCode: '10001', address: 'Flat 4-B, Block C', promoCode: 'SUMMER-20' };
  if (!(await post('/validation/validate-form', { values: valid })).valid) throw new Error('Valid form rejected.');
  const unusual = { ...valid, phone: '+44 20.7946.0958' };
  let patternId;
  const patterns = await (await fetch(base + '/patterns')).json();
  for (let i = 0; i < patterns.data.threshold; i++) {
    const result = await post('/validation/validate-form', { values: unusual });
    patternId = result.patterns.find(p => p.unusual)?.id;
  }
  if (!patternId) throw new Error('Unusual pattern not detected.');
  console.log('Frontend, API, SQLite, validation and pattern aggregation passed.');
  if (process.argv.includes('--live-ai')) {
    const status = (await (await fetch(base + '/health/ai')).json()).data;
    if (!status.available) throw new Error('Local Qwen model unavailable.');
    const rec = await post('/ai/analyze', { patternId });
    console.log('Live AI recommendation status:', rec.status);
    if (rec.status !== 'pending') console.log('Safety result:', JSON.stringify({ type: rec.payload.recommendationType, pattern: rec.payload.suggestedPattern, errors: rec.checks.errors, failedCases: rec.checks.cases.filter(c => !c.passed) }));
    if (rec.status === 'pending') {
      await post(`/recommendations/${rec.id}/approve`, {});
      const rules = (await (await fetch(base + '/rules')).json()).data;
      const phone = rules.find(rule => rule.fieldType === 'phone');
      await post(`/rules/${phone.id}/rollback`, { version: 1 });
      console.log('Live recommendation approval and rollback passed.');
    }
  }
} finally {
  await Promise.all(children.map(child => new Promise(resolve => {
    if (child.exitCode !== null || child.signalCode !== null) return resolve();
    child.once('exit', resolve);
    child.kill('SIGTERM');
  })));
  rmSync(directory, { recursive: true, force: true });
}
