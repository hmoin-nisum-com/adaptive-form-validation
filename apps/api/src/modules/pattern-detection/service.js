import { parsePhoneNumberFromString } from 'libphonenumber-js/min';
import { fieldTypes } from '@ifv/shared-contracts';
import { createHash } from 'node:crypto';

export function detectPattern(fieldType, value, result, country = 'US', ruleVersion) {
  if (result.valid) return null;
  const input = value.trim();
  const reason = result.errors[0]?.code || 'invalid';
  const phone = fieldType === 'phone' ? parsePhoneNumberFromString(input, { defaultCountry: 'US', extract: false }) : null;
  const unicode = [...input].some(char => char.codePointAt(0) > 127);
  const whitespace = /\s/u.test(input);
  const separators = /[().\-\s]/u.test(input);
  const repeated = /(.)\1{3,}/u.test(input);
  const alternatePhone = fieldType === 'phone' && /[./]/.test(input)
    ? parsePhoneNumberFromString(input.replace(/[./]/g, ' '), { defaultCountry: 'US', extract: false }) : null;
  const compactPostal = fieldType === 'postalCode' && country !== 'PK' &&
    (country === 'US' ? /^\d{5} \d{4}$/.test(input) : /^[a-z0-9]+(?:[- ]?[a-z0-9]+)$/i.test(input) &&
      /[- ]|^[a-z0-9]{6,8}$/i.test(input) && !/^[a-z0-9]+ [a-z0-9]{3}$/i.test(input));
  const unusual = Boolean((fieldType === 'phone' && (alternatePhone?.isValid() || phone?.isValid() && phone.number !== input && separators)
      && /[./]/.test(input))
    || (fieldType === 'postalCode' && compactPostal)
    || (unicode && reason !== 'required') || (repeated && input.length >= 5));
  const length = input.length;
  // Fixed categories prevent submitted text from entering storage or the AI prompt.
  const metadata = {
    fieldType, ...(ruleVersion ? { ruleVersion } : {}), ...(fieldType === 'postalCode' ? { country } : {}), failureReason: reason, lengthBucket: length <= 4 ? '0-4' : length <= 12 ? '5-12' : length <= 24 ? '13-24' : '25+',
    digitBucket: (input.match(/\d/g) || []).length >= 8 ? '8+' : '0-7',
    containsUnicode: unicode, containsWhitespace: whitespace, hasSeparators: separators,
    hasRepeatedCharacters: repeated, hasInternationalPrefix: input.startsWith('+'), unusual,
  };
  const fingerprint = createHash('sha256').update(JSON.stringify(metadata)).digest('hex');
  return { metadata, fingerprint, unusual };
}

export async function recordResults(db, entries, threshold = 3) {
  return db.$transaction(async tx => {
    await tx.metric.upsert({ where: { id: 'global' }, create: { id: 'global', attempts: entries.length, failures: entries.filter(e => !e.result.valid).length },
      update: { attempts: { increment: entries.length }, failures: { increment: entries.filter(e => !e.result.valid).length } } });
    const versions = Object.fromEntries((await tx.rule.findMany()).map(rule => [rule.fieldType, rule.activeVersion]));
    const patterns = [];
    for (const entry of entries) {
      const detected = detectPattern(entry.fieldType, entry.value, entry.result, entry.country, versions[entry.fieldType]);
      if (!detected) continue;
      const pattern = await tx.pattern.upsert({ where: { fingerprint: detected.fingerprint },
        create: { fingerprint: detected.fingerprint, fieldType: entry.fieldType, metadata: JSON.stringify(detected.metadata), unusual: detected.unusual },
        update: { count: { increment: 1 } } });
      patterns.push({ id: pattern.id, unusual: pattern.unusual, count: pattern.count, eligible: pattern.unusual && pattern.count >= threshold, metadata: detected.metadata });
    }
    return patterns;
  });
}

export async function dashboardPatterns(db, threshold) {
  const [metric, patterns, rules] = await Promise.all([
    db.metric.findUnique({ where: { id: 'global' } }),
    db.pattern.findMany({ orderBy: { updatedAt: 'desc' }, include: { recommendations: { select: { id: true, status: true } } } }),
    db.rule.findMany(),
  ]);
  const versions = Object.fromEntries(rules.map(rule => [rule.fieldType, rule.activeVersion]));
  const current = patterns.map(p => ({ ...p, metadata: JSON.parse(p.metadata) }))
    .filter(p => fieldTypes.includes(p.fieldType) && p.metadata.ruleVersion === versions[p.fieldType]);
  const all = current.slice(0, 200).map(p => ({ ...p, eligible: p.unusual && p.count >= threshold }));
  return { attempts: metric?.attempts || 0, failures: metric?.failures || 0,
    unusualCount: current.filter(p => p.unusual).length,
    recurringCount: current.filter(p => p.unusual && p.count >= threshold).length,
    threshold, patterns: all };
}
