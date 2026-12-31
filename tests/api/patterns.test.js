import { describe, expect, it } from 'vitest';
import { detectPattern } from '../../apps/api/src/modules/pattern-detection/service.js';
const failure = code => ({ valid: false, errors: [{ code }] });
describe('privacy-safe pattern detection', () => {
  it('distinguishes ordinary failures from unusual formats', () => {
    expect(detectPattern('email', 'bad', failure('email')).unusual).toBe(false);
    expect(detectPattern('phone', '+44 20.7946.0958', failure('phone')).unusual).toBe(true);
    expect(detectPattern('phone', 'abc', failure('phone')).unusual).toBe(false);
    expect(detectPattern('email', 'ok@example.com', { valid: true })).toBeNull();
    expect(detectPattern('postalCode', 'K1A-0B1', failure('postalCode'), 'CA').unusual).toBe(true);
    expect(detectPattern('postalCode', '10001 1234', failure('postalCode'), 'US').unusual).toBe(true);
  });
  it('groups equivalent shapes without retaining submitted values', () => {
    const a = detectPattern('phone', '+44 20.7946.0958', failure('phone'));
    const b = detectPattern('phone', '+44 20.7946.0123', failure('phone'));
    expect(a.fingerprint).toBe(b.fingerprint);
    expect(JSON.stringify(a)).not.toContain('7946');
    expect(JSON.stringify(a)).not.toContain('+44');
    const address = detectPattern('address', '12/A Private Road', failure('address'));
    expect(JSON.stringify(address)).not.toContain('Private');
  });
  it('separates postal evidence by country', () => {
    const a = detectPattern('postalCode', 'K1A-0B1', failure('postalCode'), 'CA');
    const b = detectPattern('postalCode', 'K1A-0B1', failure('postalCode'), 'GB');
    expect(a.fingerprint).not.toBe(b.fingerprint);
    expect(a.metadata.country).toBe('CA');
  });
});
