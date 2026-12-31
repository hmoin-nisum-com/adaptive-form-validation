import { RE2 } from 're2-wasm';
import { validateField } from '@ifv/validation-core';
import { ruleSchema } from '@ifv/shared-contracts';

export function compileSafePattern(pattern) {
  if (typeof pattern !== 'string' || !pattern.length || pattern.length > 256) throw new Error('Pattern length is outside the allowed range.');
  // Bound compilation work as well as execution. RE2 rejects backreferences and lookaround.
  if (!pattern.startsWith('^') || !pattern.endsWith('$')) throw new Error('Patterns must be anchored.');
  if ((pattern.match(/\|/g) || []).length > 12 || (pattern.match(/\(/g) || []).length > 12) throw new Error('Pattern is too complex.');
  if (/\([^)]*[+*][^)]*\)[+*{]/u.test(pattern)) throw new Error('Nested repetition is not allowed.');
  for (const match of pattern.matchAll(/\{(\d+)(?:,(\d*))?\}/g)) {
    if (Number(match[1]) > 100 || (match[2] && Number(match[2]) > 100) || match[2] === '') throw new Error('Repetition bound is too large.');
  }
  try { return new RE2(`^(?:${pattern})$`, 'u'); }
  catch { throw new Error('Pattern is invalid or unsupported by RE2.'); }
}
export function evaluatePattern(pattern, input) {
  if (input.length > 4096) return false;
  return compileSafePattern(pattern).test(input);
}
const regression = {
  email: [{ value: 'john.doe@gmail.com', expected: true }, { value: 'john.doe+work@gmail.com', expected: true }, { value: 'not-an-email', expected: false }],
  phone: [{ value: '+1 415-555-0132', expected: true }, { value: '+44 20 7946 0958', expected: true }, { value: 'abc', expected: false }],
  username: [{ value: 'john_doe', expected: true }, { value: 'john.doe', expected: true }, { value: 'john-doe', expected: true }, { value: 'a!b', expected: false }],
  fullName: [{ value: 'José O’Connor', expected: true }, { value: 'محمد خان', expected: true }, { value: 'Madonna', expected: true }, { value: '123', expected: false }],
  address: [{ value: 'Flat 4-B, Block C', expected: true }, { value: '12/A Main Road', expected: true }, { value: 'Apartment 305, Building 7', expected: true }, { value: '12345', expected: false }],
  promoCode: [{ value: 'SUMMER-20', expected: true }, { value: 'WELCOME_10', expected: true }, { value: 'SAVE20', expected: true }, { value: 'bad code', expected: false }],
};
const postalRegression = {
  US: [{ value: '10001', expected: true }, { value: '10001-1234', expected: true }, { value: 'ABC', expected: false }],
  GB: [{ value: 'SW1A 1AA', expected: true }, { value: 'GIR 0AA', expected: true }, { value: 'sw1a 1aa', expected: true }, { value: '12345', expected: false }],
  CA: [{ value: 'K1A 0B1', expected: true }, { value: 'H2B 2Y5', expected: true }, { value: 'k1a 0b1', expected: true }, { value: '12345', expected: false }],
  PK: [{ value: '75500', expected: true }, { value: 'ABC', expected: false }],
};
export async function checkCandidate(definition, testCases = [], country = 'US') {
  const checks = { schema: false, regex: false, regression: false, cases: [], errors: [] };
  const parsed = ruleSchema.safeParse(definition);
  if (!parsed.success) { checks.errors.push('Rule definition is invalid.'); return checks; }
  checks.schema = true;
  try {
    for (const pattern of [definition.pattern, ...Object.values(definition.postalPatterns || {})].filter(Boolean)) compileSafePattern(pattern);
    checks.regex = true;
  } catch (error) { checks.errors.push(error.message); return checks; }
  const cases = definition.type === 'postalCode'
    ? Object.entries(postalRegression).filter(([code]) => !['us', 'us-flexible'].includes(definition.format) || code === 'US').flatMap(([code, tests]) => [
      ...tests.map(test => ({ ...test, country: code })),
      ...(definition.postalFlexibleCountries?.includes(code) || definition.format === 'us-flexible' && code === 'US'
        ? [{ value: { US: '10001 1234', GB: 'SW1A1AA', CA: 'K1A0B1', PK: '75500' }[code], expected: true, country: code }] : []),
    ]) : regression[definition.type];
  const compatibleCases = definition.type === 'phone' && definition.format === 'e164'
    ? [{ value: '+14155552671', expected: true }, { value: '+442079460958', expected: true }, { value: 'abc', expected: false }] : cases;
  const extraCases = definition.type === 'phone' && definition.format === 'phone-flexible'
    ? [{ value: '+44 20.7946.0958', expected: true }] : [];
  for (const test of [...compatibleCases, ...extraCases, ...testCases.map(test => ({ ...test, ...(definition.type === 'postalCode' ? { country } : {}) }))]) {
    const result = await validateField(test.value, definition, { evaluatePattern, country: test.country || country });
    checks.cases.push({ ...test, actual: result.valid, passed: result.valid === test.expected });
  }
  checks.regression = checks.cases.every(test => test.passed);
  if (!checks.regression) checks.errors.push('One or more regression cases failed.');
  return checks;
}
export const isSafe = checks => checks.schema && checks.regex && checks.regression;
