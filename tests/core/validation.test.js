import { describe, expect, it } from 'vitest';
import { validateField, validateForm, defaultRules } from '@ifv/validation-core';
import { checkCandidate, compileSafePattern, evaluatePattern, isSafe } from '../../apps/api/src/modules/validation/regex-safety.js';

async function expectFormats(rule, accepted, rejected, options) {
  for (const value of accepted) expect((await validateField(value, rule, options)).valid, value).toBe(true);
  for (const value of rejected) expect((await validateField(value, rule, options)).valid, value).toBe(false);
}
describe('real-world deterministic validation', () => {
  it('checks required, length, custom messages and multiple rules', async () => {
    expect((await validateField('  ', { required: true, messages: { required: 'Needed' } })).errors[0].message).toBe('Needed');
    expect((await validateField('', {})).valid).toBe(true);
    const result = await validateField('!', { type: 'username', minLength: 3, allowedCharacters: 'abc', validate: async () => 'Custom failure' });
    expect(result.errors.map(e => e.code)).toEqual(['minLength', 'username', 'characters', 'custom']);
    expect((await validateForm({ email: 'bad' }, { email: defaultRules.email })).valid).toBe(false);
  });
  it('validates email and international phone formats', async () => {
    await expectFormats(defaultRules.email, ['john.doe@gmail.com', 'john.doe+work@gmail.com'], ['bad', 'a@', 'a b@example.com']);
    await expectFormats(defaultRules.phone, ['+1 415-555-0132', '+44 20 7946 0958', '+1 (415) 555-0132'],
      ['abc', 'call +14155552671', '+44 20.7946.0958', '+123']);
  });
  it('validates username boundaries and separators', async () => {
    await expectFormats(defaultRules.username, ['john_doe', 'john.doe', 'john-doe', 'élise_2', 'abc', 'a'.repeat(32)],
      ['ab', 'a'.repeat(33), 'john!doe', '.john', 'john..doe', 'john doe']);
  });
  it('accepts international names and common address punctuation', async () => {
    await expectFormats(defaultRules.fullName, ['José O’Connor', 'محمد خان', 'Madonna', 'Anne-Marie Smith', '李'], ['123', '!!!', 'A\nB']);
    await expectFormats(defaultRules.address, ['Flat 4-B, Block C', '12/A Main Road', 'Apartment 305, Building 7', 'A'.repeat(200)],
      ['abc', '12345', '!!!!!', 'A'.repeat(201), 'Main\nRoad']);
  });
  it('validates promo case, separators and bounds', async () => {
    await expectFormats(defaultRules.promoCode, ['SUMMER-20', 'WELCOME_10', 'SAVE20', 'save20', 'Abc_12'],
      ['abc', 'BAD CODE', 'A--BC', '_ABC', 'A'.repeat(33)]);
  });
  it('uses country-specific postal formats', async () => {
    for (const [country, accepted, rejected] of [
      ['US', ['10001', '10001-1234'], ['10001 1234', 'SW1A 1AA']],
      ['GB', ['SW1A 1AA', 'gir 0aa'], ['SW1A-1AA', '10001']],
      ['CA', ['K1A 0B1', 'k1a 0b1'], ['K1A-0B1', '10001']],
      ['PK', ['75500'], ['7550', '75500-1234', 'K1A 0B1']],
    ]) await expectFormats(defaultRules.postalCode, accepted, rejected, { country });
    expect((await validateField('K1A-0B1', { ...defaultRules.postalCode, postalFlexibleCountries: ['CA'] }, { country: 'CA' })).valid).toBe(true);
    expect((await validateField('K1A-0B1', { ...defaultRules.postalCode, postalFlexibleCountries: ['CA'] }, { country: 'GB' })).valid).toBe(false);
  });
  it('requires a safe evaluator for dynamic patterns', async () => {
    expect((await validateField('abc', { pattern: '^abc$' })).valid).toBe(false);
    expect((await validateField('abc', { pattern: '^abc$' }, { evaluatePattern })).valid).toBe(true);
  });
});
describe('regex safety', () => {
  it('rejects invalid, unsupported, nested and oversized patterns', () => {
    for (const p of ['^[a$', '^(a+)+$', '^(a)\\1$', '^(?=a)a$', '^' + 'a'.repeat(256) + '$', '^a{999}$']) {
      expect(() => compileSafePattern(p)).toThrow();
    }
    expect(evaluatePattern('^a+$', 'a'.repeat(4097))).toBe(false);
    expect(evaluatePattern('^foo|bar$', 'foobar-extra')).toBe(false);
  });
  it('checks independent regression cases for each country and field', async () => {
    const bad = await checkCandidate({ ...defaultRules.phone, format: 'phone-flexible', pattern: String.raw`^\\\\+?[0-9 ()-]{10,24}$` });
    expect(isSafe(bad)).toBe(false);
    const good = await checkCandidate({ ...defaultRules.username, pattern: '^[a-zA-Z0-9_.-]+$' });
    expect(isSafe(good)).toBe(true);
    const postal = await checkCandidate({ ...defaultRules.postalCode, postalFlexibleCountries: ['CA'],
      postalPatterns: { CA: '^[A-Za-z0-9 -]+$' } }, [], 'CA');
    expect(isSafe(postal)).toBe(true);
    expect(postal.cases.some(c => c.country === 'PK')).toBe(true);
  });
});
