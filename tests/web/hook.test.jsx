// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { useIntelligentFormValidation } from '../../apps/web/src/hooks/useIntelligentFormValidation.js';
const initialValues = { email: '' };
const rules = { email: { type: 'email', required: true } };
describe('useIntelligentFormValidation', () => {
  it('registers fields, validates on blur and submit, and resets', async () => {
    const { result } = renderHook(() => useIntelligentFormValidation({ initialValues, rules }));
    expect(result.current.register('email').value).toBe('');
    await act(async () => result.current.register('email').onBlur());
    expect(result.current.errors.email).toMatch(/required/);
    act(() => result.current.register('email').onChange({ target: { value: 'alex@example.com' } }));
    const submit = vi.fn();
    await act(async () => result.current.handleSubmit(submit)({ preventDefault() {} }));
    expect(submit).toHaveBeenCalledWith({ email: 'alex@example.com' }, expect.objectContaining({ valid: true }));
    expect(result.current.isValid).toBe(true);
    act(() => result.current.resetForm());
    expect(result.current.values).toEqual(initialValues);
    expect(result.current.errors).toEqual({});
  });
  it('ignores stale asynchronous field results', async () => {
    let resolve;
    const onValidateField = () => new Promise(r => { resolve = r; });
    const { result } = renderHook(() => useIntelligentFormValidation({ initialValues, rules, onValidateField }));
    act(() => { void result.current.validateField('email'); });
    act(() => result.current.setValue('email', 'new@example.com'));
    await act(async () => resolve({ valid: false, errors: [{ message: 'Stale' }] }));
    expect(result.current.errors).toEqual({});
  });
  it('handles API failure and revalidates when rules change', async () => {
    const onValidateForm = vi.fn().mockRejectedValue(new Error('offline'));
    const { result, rerender } = renderHook(({ currentRules }) =>
      useIntelligentFormValidation({ initialValues, rules: currentRules, onValidateForm }), { initialProps: { currentRules: rules } });
    await act(async () => result.current.handleSubmit(vi.fn())());
    expect(result.current.submitError).toMatch(/Could not validate/);
    await act(async () => rerender({ currentRules: { email: { required: false } } }));
    expect(result.current.isValid).toBe(true);
  });
});
