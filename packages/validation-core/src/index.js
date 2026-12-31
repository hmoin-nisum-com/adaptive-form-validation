import { parsePhoneNumberFromString } from 'libphonenumber-js/min';
import { z } from 'zod';

const emailSchema = z.string().email();
export const postalCountries = ['US', 'GB', 'CA', 'PK'];
export const defaultRules = {
  email: { type: 'email', required: true, maxLength: 254 },
  phone: { type: 'phone', required: true, format: 'international', maxLength: 32 },
  username: { type: 'username', required: true, minLength: 3, maxLength: 32 },
  fullName: { type: 'fullName', required: true, maxLength: 100 },
  postalCode: { type: 'postalCode', required: true, format: 'country', maxLength: 16 },
  address: { type: 'address', required: true, minLength: 5, maxLength: 200 },
  promoCode: { type: 'promoCode', required: true, minLength: 4, maxLength: 32 },
};

export function normalizeValue(value) {
  return typeof value === 'string' ? value.trim() : '';
}

// These are format checks only. They do not establish that a postal code exists.
export function validPostalCode(input, country = 'US', flexible = false) {
  const code = input.toUpperCase();
  switch (country) {
    case 'US': return (flexible ? /^\d{5}(?:[- ]\d{4})?$/ : /^\d{5}(?:-\d{4})?$/).test(code);
    case 'GB': {
      const normalized = flexible ? code.replace(/[- ]?([0-9][A-Z]{2})$/, ' $1') : code;
      return /^(?:[A-Z]{1,2}\d[A-Z\d]? \d[A-Z]{2}|GIR 0AA)$/.test(normalized);
    }
    case 'CA': {
      const normalized = flexible ? code.replace(/[- ]?([0-9][A-Z][0-9])$/, ' $1') : code;
      return /^[ABCEGHJ-NPRSTVXY]\d[ABCEGHJ-NPRSTVWXYZ] \d[ABCEGHJ-NPRSTVWXYZ]\d$/.test(normalized);
    }
    case 'PK': return /^\d{5}$/.test(code);
    default: return false;
  }
}

// Dynamic patterns require a safe evaluator. Rule data is never passed to RegExp.
export async function validateField(value, rule = {}, { evaluatePattern, country = 'US' } = {}) {
  const input = normalizeValue(value);
  const errors = [];
  const fail = (code, message) => errors.push({ code, message: rule.messages?.[code] || message });
  if (!input) {
    if (rule.required) fail('required', 'This field is required.');
    return { valid: !errors.length, errors };
  }
  if (input.length > 4096) {
    fail('length', 'Input is too long.');
    return { valid: false, errors };
  }
  if (rule.minLength && input.length < rule.minLength) fail('minLength', `Use at least ${rule.minLength} characters.`);
  if (rule.maxLength && input.length > rule.maxLength) fail('maxLength', `Use at most ${rule.maxLength} characters.`);
  if (rule.type === 'email' && !emailSchema.safeParse(input).success) fail('email', 'Enter a valid email address.');
  if (rule.type === 'phone') {
    const phone = parsePhoneNumberFromString(input, { defaultCountry: 'US', extract: false });
    const allowed = rule.format === 'phone-flexible' ? /^[+\d\s()./-]+$/u : /^[+\d\s()-]+$/u;
    if (!phone?.isValid() || !allowed.test(input) || (rule.format === 'e164' && phone.number !== input)) {
      fail('phone', 'Enter a valid phone number with a country prefix, using spaces, hyphens or parentheses.');
    }
  }
  if (rule.type === 'username' && !/^[\p{L}\p{N}]+(?:[_.-][\p{L}\p{N}]+)*$/u.test(input)) {
    fail('username', 'Use letters and numbers, with dots, hyphens or underscores between them.');
  }
  if (rule.type === 'fullName' && (!/\p{L}/u.test(input) || !/^[\p{L}\p{M}\p{Zs}'’·.-]+$/u.test(input))) {
    fail('fullName', 'Use letters, spaces, apostrophes, hyphens or periods for the name.');
  }
  if (rule.type === 'postalCode' && ((['us', 'us-flexible'].includes(rule.format) && country !== 'US') ||
    !validPostalCode(input, country, rule.postalFlexibleCountries?.includes(country) || rule.format === 'us-flexible' && country === 'US'))) {
    fail('postalCode', `Enter a postal code in the expected ${country} format.`);
  }
  if (rule.type === 'address' && (!/\p{L}/u.test(input) || !/^[\p{L}\p{M}\p{N}\p{Zs}.,'’/#&():-]+$/u.test(input))) {
    fail('address', 'Use address letters, numbers, spaces and common punctuation.');
  }
  if (rule.type === 'promoCode' && !/^[A-Za-z0-9]+(?:[-_][A-Za-z0-9]+)*$/.test(input)) {
    fail('promoCode', 'Use letters and numbers, with hyphens or underscores between them.');
  }
  if (rule.allowedCharacters && [...input].some(c => !rule.allowedCharacters.includes(c))) fail('characters', 'Contains unsupported characters.');
  const pattern = rule.type === 'postalCode'
    ? rule.postalPatterns?.[country] || (['us', 'us-flexible'].includes(rule.format) && country === 'US' ? rule.pattern : undefined)
    : rule.pattern;
  if (pattern) {
    if (!evaluatePattern) fail('patternUnavailable', 'This rule requires server validation.');
    else {
      try { if (!await evaluatePattern(pattern, input)) fail('pattern', 'The format is not accepted.'); }
      catch { fail('pattern', 'The format rule could not be evaluated.'); }
    }
  }
  if (typeof rule.validate === 'function') {
    const result = await rule.validate(input);
    if (result !== true && result !== undefined) fail('custom', typeof result === 'string' ? result : 'Invalid value.');
  }
  return { valid: !errors.length, errors };
}

export async function validateForm(values, rules, options) {
  const entries = await Promise.all(Object.entries(rules).map(async ([name, rule]) =>
    [name, await validateField(values[name], rule, options)]));
  const fields = Object.fromEntries(entries);
  return { valid: entries.every(([, result]) => result.valid), fields };
}
