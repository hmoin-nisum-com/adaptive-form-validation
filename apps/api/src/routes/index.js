import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { z, validateSchema, formSchema, fieldTypes } from '@ifv/shared-contracts';
import { validateOne, validateAll } from '../modules/validation/service.js';
import { recordResults, dashboardPatterns } from '../modules/pattern-detection/service.js';
import { createRecommendation, reviewRecommendation, listRules, unpackRule, describeRecommendation, rollbackRule } from '../modules/rule-management/service.js';
import { config } from '../config/index.js';
import { AppError } from '../utils/errors.js';

const idSchema = z.string().min(1).max(100);
const reviewSchema = z.object({}).strict();
export function createRoutes({ db, provider }) {
  const router = Router();
  const send = (res, data, status = 200) => res.status(status).json({ data });
  const id = req => idSchema.parse(req.params.id);
  router.get('/health', async (_req, res) => {
    await db.$queryRaw`SELECT 1`;
    send(res, { backend: 'up', database: 'up' });
  });
  router.get('/health/ai', async (_req, res) => send(res, await provider.status()));
  router.post('/validation/validate', async (req, res) => {
    const { fieldType, value, country } = validateSchema.parse(req.body);
    send(res, await validateOne(db, fieldType, value, country));
  });
  router.post('/validation/validate-form', async (req, res) => {
    const { values, country } = formSchema.parse(req.body);
    const result = await validateAll(db, values, country);
    const patterns = await recordResults(db, Object.entries(result.fields).map(([fieldType, fieldResult]) => ({ fieldType, value: values[fieldType], country, result: fieldResult })), config.threshold);
    send(res, { ...result, patterns });
  });
  router.post('/patterns/analyze', async (req, res) => {
    const { fieldType, value, country } = validateSchema.parse(req.body);
    const result = await validateOne(db, fieldType, value, country);
    const patterns = await recordResults(db, [{ fieldType, value, country, result }], config.threshold);
    send(res, { result, patterns });
  });
  router.get('/patterns', async (_req, res) => send(res, await dashboardPatterns(db, config.threshold)));
  const aiLimit = rateLimit({ windowMs: 60_000, limit: 5, standardHeaders: 'draft-7', legacyHeaders: false,
    message: { error: { message: 'AI analysis rate limit reached. Try again later.' } } });
  router.post('/ai/analyze', aiLimit, async (req, res) => {
    const { patternId } = z.object({ patternId: idSchema }).strict().parse(req.body);
    send(res, await createRecommendation(db, provider, patternId, config.threshold), 201);
  });
  const recommendationView = async rec => {
    const rule = await db.rule.findUnique({ where: { id: rec.ruleId }, include: { versions: true } });
    return describeRecommendation(rec, rule);
  };
  router.get('/recommendations', async (_req, res) => {
    const rows = await db.recommendation.findMany({ orderBy: { createdAt: 'desc' }, take: 200, include: { pattern: true } });
    send(res, await Promise.all(rows.filter(row => fieldTypes.includes(JSON.parse(row.payload).fieldType)).map(recommendationView)));
  });
  router.get('/recommendations/:id', async (req, res) => {
    const rec = await db.recommendation.findUnique({ where: { id: id(req) }, include: { reviews: true, pattern: true } });
    if (!rec) throw new AppError(404, 'Recommendation not found.');
    send(res, await recommendationView(rec));
  });
  for (const decision of ['approve', 'reject']) {
    router.post(`/recommendations/:id/${decision}`, async (req, res) => {
      reviewSchema.parse(req.body);
      send(res, await reviewRecommendation(db, id(req), decision));
    });
  }
  router.get('/rules', async (_req, res) => send(res, await listRules(db)));
  const getRule = async ruleId => {
    const rule = await db.rule.findUnique({ where: { id: ruleId }, include: { versions: true } });
    if (!rule) throw new AppError(404, 'Rule not found.');
    return unpackRule(rule);
  };
  router.get('/rules/:id', async (req, res) => send(res, await getRule(id(req))));
  router.get('/rules/:id/history', async (req, res) => {
    const rule = await getRule(id(req));
    const audit = await db.auditEvent.findMany({ where: { entityId: rule.id }, orderBy: { createdAt: 'desc' } });
    send(res, { versions: rule.versions, audit: audit.map(a => ({ ...a, detail: JSON.parse(a.detail) })) });
  });
  router.post('/rules/:id/rollback', async (req, res) => {
    const { version } = z.object({ version: z.number().int().positive() }).strict().parse(req.body);
    send(res, await rollbackRule(db, id(req), version));
  });
  router.get('/system/audit', async (_req, res) => send(res, (await db.auditEvent.findMany({ orderBy: { createdAt: 'desc' }, take: 100 })).map(a => ({ ...a, detail: JSON.parse(a.detail) }))));
  return router;
}
