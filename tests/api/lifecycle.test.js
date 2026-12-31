import { beforeAll, afterAll, describe, expect, it } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import request from 'supertest';
import { createDatabase } from '../../apps/api/src/infrastructure/database/client.js';
import { seedDatabase } from '../../apps/api/src/infrastructure/database/seed.js';
import { MockAiProvider } from '../../apps/api/src/infrastructure/ai-providers/mock.js';
import { createApp } from '../../apps/api/src/app.js';

let dir, db, provider, app;
const valid = { email: 'alex@example.com', phone: '+14155552671', username: 'alex_123' };
const unusual = { ...valid, phone: '+44 20.7946.0958' };
const proposal = { recommendationType: 'adjust_rule', fieldType: 'phone', suggestedPattern: '^[+]?[0-9 ().-]{10,32}$',
  reason: 'Support common international separators.', confidence: .85, riskLevel: 'medium', requiresHumanApproval: true, testCases: [] };
beforeAll(async () => {
  dir = mkdtempSync(join(tmpdir(), 'ifv-test-'));
  const url = 'file:' + join(dir, 'test.db');
  const migration = spawnSync(process.execPath, ['apps/api/scripts/prisma.js', 'migrate', 'deploy'], {
    cwd: process.cwd(), env: { ...process.env, DATABASE_URL: url }, encoding: 'utf8',
  });
  if (migration.status !== 0) throw new Error(migration.stdout + migration.stderr);
  db = createDatabase({ datasourceUrl: url });
  await seedDatabase(db);
  provider = new MockAiProvider(proposal);
  app = createApp({ db, provider });
});
afterAll(async () => { await db?.$disconnect(); if (dir) rmSync(dir, { recursive: true, force: true }); });

describe('validation and governance lifecycle', () => {
  it('validates, aggregates, reviews, activates and rolls back without storing inputs', async () => {
    const post = (path, body) => request(app).post('/api' + path).send(body);
    const get = path => request(app).get('/api' + path);
    expect((await get('/health')).body.data.database).toBe('up');
    expect((await post('/validation/validate-form', { values: valid })).body.data.valid).toBe(true);
    expect((await post('/validation/validate-form', { values: { ...valid, email: 'bad' } })).body.data.valid).toBe(false);
    expect(provider.calls).toHaveLength(0);
    let patternId;
    for (let i = 0; i < 3; i++) {
      const result = await post('/validation/validate-form', { values: unusual });
      expect(result.body.data.valid).toBe(false);
      patternId = result.body.data.patterns.find(p => p.unusual).id;
      if (i === 0) expect((await post('/ai/analyze', { patternId })).status).toBe(409);
    }
    const analysis = await post('/ai/analyze', { patternId });
    expect(analysis.status).toBe(201);
    const rec = analysis.body.data;
    expect(rec.status).toBe('pending');
    expect(rec.checks.regression).toBe(true);
    expect(JSON.stringify(provider.calls)).not.toContain('7946');
    expect((await post(`/recommendations/${rec.id}/approve`, {})).body.data.status).toBe('approved');
    expect((await post('/validation/validate-form', { values: unusual })).body.data.valid).toBe(true);
    const rule = (await get('/rules')).body.data.find(r => r.fieldType === 'phone');
    expect(rule.activeVersion).toBe(2);
    expect((await post(`/rules/${rule.id}/rollback`, { version: 1 })).body.data.activeVersion).toBe(3);
    expect((await post('/validation/validate-form', { values: unusual })).body.data.valid).toBe(false);
    const history = (await get(`/rules/${rule.id}/history`)).body.data;
    expect(history.versions).toHaveLength(3);
    expect(history.audit.map(a => a.action)).toContain('rule.rollback');
    expect(JSON.stringify(await db.pattern.findMany())).not.toContain('7946');
  });
  it('blocks unsafe AI proposals and permits rejection', async () => {
    for (let i = 0; i < 3; i++) await request(app).post('/api/patterns/analyze').send({ fieldType: 'email', value: 'é@example.com' });
    const pattern = (await db.pattern.findMany()).find(p => p.fieldType === 'email' && p.unusual);
    provider.response = { ...proposal, fieldType: 'email', suggestedPattern: '^(a+)+$' };
    const rec = (await request(app).post('/api/ai/analyze').send({ patternId: pattern.id })).body.data;
    expect(rec.status).toBe('blocked');
    expect(rec.checks.regex).toBe(false);
    expect((await request(app).post(`/api/recommendations/${rec.id}/approve`).send({})).status).toBe(409);
    expect((await request(app).post(`/api/recommendations/${rec.id}/reject`).send({})).body.data.status).toBe('rejected');
  });
  it('validates all seven fields and safely activates a country-specific postal change', async () => {
    const values = { ...valid, fullName: 'José O’Connor', postalCode: 'K1A 0B1', address: '12/A Main Road', promoCode: 'SAVE20' };
    const good = await request(app).post('/api/validation/validate-form').send({ values, country: 'CA' });
    expect(good.body.data.valid).toBe(true);
    let patternId;
    for (let i = 0; i < 3; i++) {
      const response = await request(app).post('/api/validation/validate-form').send({ values: { ...values, postalCode: 'K1A-0B1' }, country: 'CA' });
      patternId = response.body.data.patterns.find(p => p.unusual).id;
    }
    provider.response = { ...proposal, fieldType: 'postalCode', suggestedPattern: '^[A-Za-z0-9 -]+$' };
    const rec = (await request(app).post('/api/ai/analyze').send({ patternId })).body.data;
    expect(rec.status).toBe('pending');
    expect((await request(app).post(`/api/recommendations/${rec.id}/approve`).send({})).status).toBe(200);
    expect((await request(app).post('/api/validation/validate').send({ fieldType: 'postalCode', value: 'K1A-0B1', country: 'CA' })).body.data.valid).toBe(true);
    expect((await request(app).post('/api/validation/validate').send({ fieldType: 'postalCode', value: 'SW1A-1AA', country: 'GB' })).body.data.valid).toBe(false);
    const view = (await request(app).get(`/api/recommendations/${rec.id}`)).body.data;
    expect(view.currentRule.type).toBe('postalCode');
    expect(view.suggestedRule.postalPatterns.CA).toBeTruthy();
    expect(view.evidence.metadata.country).toBe('CA');
    const sent = JSON.stringify(provider.calls);
    for (const secret of ['José', '12/A Main Road', 'SAVE20', 'K1A-0B1']) expect(sent).not.toContain(secret);
  });
  it('keeps non-actionable advice informational', async () => {
    for (let i = 0; i < 3; i++) await request(app).post('/api/patterns/analyze').send({ fieldType: 'email', value: 'élise@exämple.org' });
    const pattern = (await db.pattern.findMany()).find(p => p.fieldType === 'email' && p.fingerprint &&
      JSON.parse(p.metadata).lengthBucket === '13-24');
    provider.response = { ...proposal, fieldType: 'email', recommendationType: 'use_library', suggestedPattern: null };
    const rec = (await request(app).post('/api/ai/analyze').send({ patternId: pattern.id })).body.data;
    expect(rec.status).toBe('informational');
    expect((await request(app).post(`/api/recommendations/${rec.id}/approve`).send({})).status).toBe(409);
  });
  it('rejects malformed, oversized and cross-origin requests', async () => {
    expect((await request(app).post('/api/validation/validate').send({ fieldType: 'other', value: 'x' })).status).toBe(400);
    expect((await request(app).post('/api/validation/validate').send({ fieldType: 'email', value: 'x'.repeat(5000) })).status).toBe(400);
    expect((await request(app).post('/api/validation/validate').set('Origin', 'https://example.org').send({})).status).toBe(403);
    expect((await request(app).post('/api/validation/validate').set('Content-Type', 'application/json').send('{')).status).toBe(400);
  });
  it('keeps validation working when AI is unavailable', async () => {
    provider.unavailable = true;
    app = createApp({ db, provider });
    expect((await request(app).get('/api/health/ai')).body.data.available).toBe(false);
    for (let i = 0; i < 3; i++) await request(app).post('/api/patterns/analyze').send({ fieldType: 'phone', value: unusual.phone });
    const phone = (await db.pattern.findMany()).find(p => p.fieldType === 'phone' && p.unusual &&
      JSON.parse(p.metadata).ruleVersion === 3);
    expect((await request(app).post('/api/ai/analyze').send({ patternId: phone.id })).status).toBe(503);
    expect((await request(app).post('/api/validation/validate-form').send({ values: valid })).body.data.valid).toBe(true);
  });
});
