import { z } from 'zod';
export { z };
export const fieldTypes = ['email', 'phone', 'username', 'fullName', 'postalCode', 'address', 'promoCode'];
export const countries = ['US', 'GB', 'CA', 'PK'];
export const countrySchema = z.enum(countries);
export const fieldTypeSchema = z.enum(fieldTypes);
export const valueSchema = z.string().max(4096);
export const validateSchema = z.object({ fieldType: fieldTypeSchema, value: valueSchema, country: countrySchema.optional() }).strict();
export const formSchema = z.object({
  values: z.object({
    email: valueSchema, phone: valueSchema, username: valueSchema,
    fullName: valueSchema.optional(), postalCode: valueSchema.optional(), address: valueSchema.optional(), promoCode: valueSchema.optional(),
  }).strict(), country: countrySchema.optional(),
}).strict();
const patternSchema = z.string().min(1).max(256);
export const ruleSchema = z.object({
  type: fieldTypeSchema, required: z.boolean(), minLength: z.number().int().min(1).max(256).optional(),
  maxLength: z.number().int().min(1).max(256).optional(),
  format: z.enum(['e164', 'international', 'phone-flexible', 'us', 'us-flexible', 'country']).optional(),
  pattern: patternSchema.optional(),
  postalPatterns: z.object({ US: patternSchema.optional(), GB: patternSchema.optional(), CA: patternSchema.optional(), PK: patternSchema.optional() }).strict().optional(),
  postalFlexibleCountries: z.array(countrySchema).max(4).optional(),
}).strict();

export const recommendationSchema = z.object({
  recommendationType: z.enum(['keep', 'adjust_rule', 'replace_regex', 'use_library', 'more_evidence']),
  fieldType: fieldTypeSchema,
  suggestedPattern: z.string().max(256).nullable(),
  reason: z.string().min(1).max(1000),
  confidence: z.number().min(0).max(1),
  riskLevel: z.enum(['low', 'medium', 'high']),
  requiresHumanApproval: z.literal(true),
  testCases: z.array(z.object({ value: z.string().max(128), expected: z.boolean() }).strict()).max(12),
}).strict();
