import { recommendationSchema, fieldTypes, z } from '@ifv/shared-contracts';
import { config } from '../../config/index.js';

const outputSchema = {
  type: 'object', additionalProperties: false,
  required: ['recommendationType','fieldType','suggestedPattern','reason','confidence','riskLevel','requiresHumanApproval','testCases'],
  properties: {
    recommendationType: { type: 'string', enum: ['keep','adjust_rule','replace_regex','use_library','more_evidence'] },
    fieldType: { type: 'string', enum: fieldTypes },
    suggestedPattern: { anyOf: [{ type: 'string' }, { type: 'null' }] },
    reason: { type: 'string' }, confidence: { type: 'number' },
    riskLevel: { type: 'string', enum: ['low','medium','high'] }, requiresHumanApproval: { type: 'boolean' },
    testCases: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['value','expected'], properties: { value: { type: 'string' }, expected: { type: 'boolean' } } } },
  },
};
const examples = {
  email: ['alex@example.com', 'not-an-email'],
  phone: ['+14155552671', '+44 20 7946 0958', '+44 20.7946.0958', 'abc'],
  username: ['john_doe', 'john.doe', 'john-doe', 'bad!name'],
  fullName: ['Alex Morgan', '李', '123'],
  postalCode: [],
  address: ['Unit 4-B, Example Building', '12/A Example Road', '12345'],
  promoCode: ['SUMMER-20', 'WELCOME_10', 'SAVE20', 'bad code'],
};
export class AiUnavailableError extends Error {}
export class OllamaProvider {
  constructor({ baseUrl = config.ollamaUrl, model = config.model, timeout = config.timeout, fetchImpl = fetch } = {}) {
    Object.assign(this, { baseUrl, model, timeout, fetchImpl });
  }
  async status() {
    try {
      const response = await this.fetchImpl(`${this.baseUrl}/api/tags`, { signal: AbortSignal.timeout(2500) });
      if (!response.ok) throw new Error('Unavailable');
      const data = await response.json();
      const modelAvailable = Array.isArray(data.models) && data.models.some(m => m.name === this.model || m.model === this.model);
      return { reachable: true, modelAvailable, available: modelAvailable, model: this.model };
    } catch { return { reachable: false, modelAvailable: false, available: false, model: this.model }; }
  }
  async analyze({ fieldType, metadata, rule }) {
    if (!examples[fieldType]) throw new AiUnavailableError('This field is excluded from AI analysis.');
    // Construct the prompt from an allowlist. No submitted values are accepted here.
    const country = ['US', 'GB', 'CA', 'PK'].includes(metadata.country) ? metadata.country : 'US';
    const postalExamples = {
      US: ['10001', '10001-1234', '10001 1234', 'ABC'],
      GB: ['SW1A 1AA', 'SW1A1AA', 'ABC'],
      CA: ['K1A 0B1', 'K1A0B1', 'ABC'],
      PK: ['75500', 'ABC'],
    };
    const context = {
      fieldType, pattern: {
        failureReason: ['required','length','minLength','maxLength','email','phone','username','fullName','postalCode','address','promoCode','pattern'].includes(metadata.failureReason) ? metadata.failureReason : 'invalid',
        lengthBucket: ['0-4','5-12','13-24','25+'].includes(metadata.lengthBucket) ? metadata.lengthBucket : 'unknown',
        digitBucket: ['0-7','8+'].includes(metadata.digitBucket) ? metadata.digitBucket : 'unknown',
        containsUnicode: metadata.containsUnicode === true, containsWhitespace: metadata.containsWhitespace === true,
        hasSeparators: metadata.hasSeparators === true, hasRepeatedCharacters: metadata.hasRepeatedCharacters === true,
        hasInternationalPrefix: metadata.hasInternationalPrefix === true, ...(fieldType === 'postalCode' ? { country } : {}),
      },
      currentRule: { type: rule.type, required: rule.required, format: rule.format, minLength: rule.minLength, maxLength: rule.maxLength, hasPattern: Boolean(rule.pattern || Object.keys(rule.postalPatterns || {}).length) },
      syntheticExamples: fieldType === 'postalCode' ? postalExamples[country] : examples[fieldType],
      expectedBehavior: {
        email: 'Accept ordinary valid email addresses; reject malformed addresses.',
        phone: 'Accept valid international numbers with spaces, hyphens, parentheses and dots when the library recognizes them. The library still checks validity.',
        username: 'Accept letters and numbers separated by dots, hyphens or underscores.',
        fullName: 'Accept Unicode names including mononyms, spaces, hyphens and apostrophes. Reject control characters.',
        postalCode: 'Use the selected country format. Consider common separator variations only for that country.',
        address: 'Accept realistic addresses containing letters and normal punctuation. Do not verify deliverability.',
        promoCode: 'Accept case variations and alphanumeric codes with hyphen or underscore separators.',
      }[fieldType],
    };
    let response;
    try {
      response = await this.fetchImpl(`${this.baseUrl}/api/chat`, {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ model: this.model, stream: false, think: false, options: { temperature: 0 }, format: outputSchema,
          messages: [
            { role: 'system', content: 'Return a JSON recommendation matching the schema. For adjust_rule or replace_regex, suggestedPattern must contain ONLY a regex string starting with ^ and ending with $. Never put JSON, metadata, prose, or slash delimiters in suggestedPattern. Use character classes such as [+] and [0-9] instead of backslash escapes. Do not use any backslashes in suggestedPattern. Keep all provided valid synthetic formats, including canonical short international numbers, and avoid length bounds that exclude them. For example, an anchored phone format pattern is ^[+]?[0-9 ().-]{10,32}$. The application independently checks phone validity. For keep, use_library, or more_evidence set suggestedPattern to null. For phone separator adjustments, prefer the example pattern exactly; the phone library checks number validity. Use only the supplied synthetic examples for testCases, or return an empty array. Do not invent test values. Recommend conservatively. Never approve changes.' },
            { role: 'user', content: JSON.stringify(context) },
          ] }),
        signal: AbortSignal.timeout(this.timeout),
      });
      if (!response.ok) throw new Error('Unavailable');
    } catch { throw new AiUnavailableError('Local AI is unavailable or timed out.'); }
    try {
      const data = await response.json();
      const raw = recommendationSchema.extend({ requiresHumanApproval: z.boolean() }).parse(JSON.parse(data.message.content));
      // Approval is enforced by the application, regardless of the model's flag.
      const parsed = recommendationSchema.parse({ ...raw, requiresHumanApproval: true });
      if (parsed.fieldType !== fieldType) throw new Error('Field mismatch');
      return parsed;
    } catch { throw new AiUnavailableError('Local AI returned an invalid recommendation.'); }
  }
}
