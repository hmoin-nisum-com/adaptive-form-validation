import { fieldTypes } from '@ifv/shared-contracts';
import { validateField, validateForm } from '@ifv/validation-core';
import { evaluatePattern } from './regex-safety.js';
export async function activeRules(db) {
  const rules = await db.rule.findMany({ include: { versions: true } });
  return Object.fromEntries(rules.filter(rule => fieldTypes.includes(rule.fieldType)).map(rule => {
    const version = rule.versions.find(v => v.version === rule.activeVersion);
    if (!version) throw new Error('Missing active rule');
    return [rule.fieldType, JSON.parse(version.definition)];
  }));
}
export async function validateOne(db, fieldType, value, country = 'US') {
  const rules = await activeRules(db);
  if (!rules[fieldType]) throw new Error('Missing rule');
  return validateField(value, rules[fieldType], { evaluatePattern, country });
}
export async function validateAll(db, values, country = 'US') {
  const rules = await activeRules(db);
  // Older clients may submit the original three fields.
  const submittedRules = Object.fromEntries(Object.entries(rules).filter(([name]) => Object.hasOwn(values, name)));
  return validateForm(values, submittedRules, { evaluatePattern, country });
}
