import { defaultRules } from '@ifv/validation-core';
export async function seedDatabase(db) {
  for (const [fieldType, definition] of Object.entries(defaultRules)) {
    await db.rule.upsert({ where: { fieldType }, update: {}, create: {
      fieldType, name: `${fieldType} validation`, activeVersion: 1,
      versions: { create: { version: 1, definition: JSON.stringify(definition), status: 'active', source: 'seed', approvedBy: 'system' } },
    } });
  }
  // Upgrade legacy defaults without overwriting reviewed definitions or history.
  await db.$transaction(async tx => {
    for (const fieldType of ['phone', 'postalCode']) {
      const rule = await tx.rule.findUnique({ where: { fieldType }, include: { versions: true } });
      const active = rule.versions.find(v => v.version === rule.activeVersion);
      const old = JSON.parse(active.definition);
      let next;
      if (fieldType === 'phone' && active.source === 'seed' && old.format === 'e164') {
        next = { ...old, format: 'international' };
      }
      if (fieldType === 'postalCode' && !active.source.startsWith('rollback:') && ['us', 'us-flexible'].includes(old.format)) {
        const { format, pattern, ...rest } = old;
        next = { ...rest, format: 'country', maxLength: 16,
          ...(pattern ? { postalPatterns: { US: pattern } } : {}),
          ...(format === 'us-flexible' ? { postalFlexibleCountries: ['US'] } : {}) };
      }
      if (!next) continue;
      const version = Math.max(...rule.versions.map(v => v.version)) + 1;
      await tx.ruleVersion.update({ where: { id: active.id }, data: { status: 'archived' } });
      await tx.ruleVersion.create({ data: { ruleId: rule.id, version, definition: JSON.stringify(next),
        status: 'active', source: 'country-demo-upgrade', approvedBy: 'system' } });
      await tx.rule.update({ where: { id: rule.id }, data: { activeVersion: version } });
      await tx.auditEvent.create({ data: { action: 'rule.upgraded', entityId: rule.id, actor: 'system',
        detail: JSON.stringify({ from: rule.activeVersion, to: version, reason: 'Updated demo formats' }) } });
    }
  });
  await db.metric.upsert({ where: { id: 'global' }, update: {}, create: { id: 'global' } });
}
