import { recommendationSchema, fieldTypes, countrySchema } from '@ifv/shared-contracts';
import { checkCandidate, isSafe } from '../validation/regex-safety.js';
import { AppError } from '../../utils/errors.js';

const actionable = type => ['adjust_rule', 'replace_regex'].includes(type);
function candidateFor(base, payload, country = 'US') {
  if (!actionable(payload.recommendationType) || !payload.suggestedPattern) return null;
  const next = { ...base, pattern: payload.suggestedPattern };
  if (base.type === 'phone') next.format = 'phone-flexible';
  if (base.type === 'postalCode') {
    delete next.pattern;
    next.postalPatterns = { ...base.postalPatterns, [country]: payload.suggestedPattern };
    next.postalFlexibleCountries = [...new Set([...(base.postalFlexibleCountries || []), country])];
  }
  return next;
}
const audit = (tx, action, entityId, actor, detail) => tx.auditEvent.create({ data: { action, entityId, actor, detail: JSON.stringify(detail) } });
export function unpackRecommendation(rec) {
  return { ...rec, payload: JSON.parse(rec.payload), checks: JSON.parse(rec.checks) };
}
export function describeRecommendation(rec, rule) {
  const unpacked = unpackRecommendation(rec);
  const base = rule?.versions.find(version => version.version === rec.baseVersion);
  const currentRule = base ? JSON.parse(base.definition) : null;
  const evidence = rec.pattern ? { count: rec.pattern.count, metadata: JSON.parse(rec.pattern.metadata) } : null;
  const country = countrySchema.catch('US').parse(evidence?.metadata.country);
  delete unpacked.pattern;
  return { ...unpacked, currentRule, suggestedRule: currentRule ? candidateFor(currentRule, unpacked.payload, country) : null, evidence };
}
export async function createRecommendation(db, provider, patternId, threshold) {
  const pattern = await db.pattern.findUnique({ where: { id: patternId } });
  if (!pattern) throw new AppError(404, 'Pattern not found.');
  if (!fieldTypes.includes(pattern.fieldType)) throw new AppError(409, 'This field is no longer analyzed.');
  if (!pattern.unusual || pattern.count < threshold) throw new AppError(409, 'More unusual occurrences are required.');
  const rule = await db.rule.findUnique({ where: { fieldType: pattern.fieldType }, include: { versions: true } });
  if (JSON.parse(pattern.metadata).ruleVersion !== rule.activeVersion) throw new AppError(409, 'This evidence is from an older rule. Collect new occurrences.');
  const base = JSON.parse(rule.versions.find(v => v.version === rule.activeVersion).definition);
  const existing = await db.recommendation.findFirst({ where: { patternId, baseVersion: rule.activeVersion, status: { in: ['pending', 'blocked', 'informational'] } } });
  if (existing) return unpackRecommendation(existing);
  const raw = await provider.analyze({ fieldType: pattern.fieldType, metadata: JSON.parse(pattern.metadata), rule: base });
  const parsed = recommendationSchema.safeParse(raw);
  if (!parsed.success || parsed.data.fieldType !== pattern.fieldType) throw new AppError(422, 'Invalid AI recommendation.');
  const payload = parsed.data;
  const country = countrySchema.catch('US').parse(JSON.parse(pattern.metadata).country);
  const candidate = candidateFor(base, payload, country);
  const checks = candidate ? await checkCandidate(candidate, payload.testCases, country) : { schema: false, regex: false, regression: false, cases: [], errors: ['This recommendation does not propose an activatable rule.'] };
  const status = !actionable(payload.recommendationType) ? 'informational' : candidate && isSafe(checks) ? 'pending' : 'blocked';
  return db.$transaction(async tx => {
    const rec = await tx.recommendation.create({ data: { patternId, ruleId: rule.id, baseVersion: rule.activeVersion,
      payload: JSON.stringify(payload), checks: JSON.stringify(checks), status } });
    await audit(tx, 'recommendation.created', rec.id, 'system', { status });
    return unpackRecommendation(rec);
  });
}
export async function reviewRecommendation(db, id, decision) {
  return db.$transaction(async tx => {
    const rec = await tx.recommendation.findUnique({ where: { id }, include: { pattern: true } });
    if (!rec) throw new AppError(404, 'Recommendation not found.');
    if (!['pending', 'blocked', 'informational'].includes(rec.status)) throw new AppError(409, 'Recommendation has already been reviewed.');
    if (decision === 'approve') {
      if (rec.status !== 'pending') throw new AppError(409, 'Blocked recommendations cannot be approved.');
      const rule = await tx.rule.findUnique({ where: { id: rec.ruleId }, include: { versions: true } });
      if (JSON.parse(rec.pattern.metadata).ruleVersion !== rule.activeVersion) throw new AppError(409, 'This evidence is from an older rule.');
      if (rule.activeVersion !== rec.baseVersion) throw new AppError(409, 'Rule changed. Analyze the pattern again.');
      const base = JSON.parse(rule.versions.find(v => v.version === rule.activeVersion).definition);
      const payload = recommendationSchema.parse(JSON.parse(rec.payload));
      const country = countrySchema.catch('US').parse(JSON.parse(rec.pattern.metadata).country);
      const candidate = candidateFor(base, payload, country);
      if (!candidate) throw new AppError(409, 'No activatable rule.');
      const checks = await checkCandidate(candidate, payload.testCases, country);
      if (!isSafe(checks)) throw new AppError(409, 'Safety checks failed.');
      const nextVersion = Math.max(...rule.versions.map(v => v.version)) + 1;
      await tx.ruleVersion.updateMany({ where: { ruleId: rule.id, status: 'active' }, data: { status: 'archived' } });
      await tx.ruleVersion.create({ data: { ruleId: rule.id, version: nextVersion, definition: JSON.stringify(candidate), status: 'active', source: 'ai-review', approvedBy: 'local-reviewer' } });
      await tx.rule.update({ where: { id: rule.id }, data: { activeVersion: nextVersion } });
      await audit(tx, 'rule.activated', rule.id, 'local-reviewer', { version: nextVersion, recommendationId: id });
    }
    const status = decision === 'approve' ? 'approved' : 'rejected';
    await tx.recommendation.update({ where: { id }, data: { status } });
    await tx.review.create({ data: { recommendationId: id, decision, actor: 'local-reviewer' } });
    await audit(tx, `recommendation.${status}`, id, 'local-reviewer', {});
    return { id, status };
  });
}
export function unpackRule(rule) {
  return { ...rule, versions: rule.versions.map(v => ({ ...v, definition: JSON.parse(v.definition) })).sort((a,b) => b.version - a.version) };
}
export async function listRules(db) {
  return (await db.rule.findMany({ include: { versions: true } })).filter(rule => fieldTypes.includes(rule.fieldType)).map(unpackRule);
}
export async function rollbackRule(db, id, version) {
  return db.$transaction(async tx => {
    const rule = await tx.rule.findUnique({ where: { id }, include: { versions: true } });
    if (!rule) throw new AppError(404, 'Rule not found.');
    const previous = rule.versions.find(v => v.version === version);
    if (!previous) throw new AppError(404, 'Version not found.');
    if (version === rule.activeVersion) throw new AppError(409, 'Version is already active.');
    const checks = await checkCandidate(JSON.parse(previous.definition));
    if (!isSafe(checks)) throw new AppError(409, 'Historical version failed safety checks.');
    const nextVersion = Math.max(...rule.versions.map(v => v.version)) + 1;
    await tx.ruleVersion.updateMany({ where: { ruleId: id, status: 'active' }, data: { status: 'archived' } });
    await tx.ruleVersion.create({ data: { ruleId: id, version: nextVersion, definition: previous.definition, status: 'active', source: `rollback:${version}`, approvedBy: 'local-reviewer' } });
    await tx.rule.update({ where: { id }, data: { activeVersion: nextVersion } });
    await audit(tx, 'rule.rollback', id, 'local-reviewer', { from: rule.activeVersion, to: nextVersion, restored: version });
    return { id, activeVersion: nextVersion };
  });
}
