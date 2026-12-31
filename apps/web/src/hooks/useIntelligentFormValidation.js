import { useCallback, useEffect, useRef, useState } from 'react';
import { validateField as runField, validateForm as runForm } from '@ifv/validation-core';

const errorsFrom = fields => Object.fromEntries(Object.entries(fields).filter(([, result]) => !result.valid)
  .map(([name, result]) => [name, result.errors[0]?.message || 'Invalid value.']));

export function useIntelligentFormValidation({ initialValues, rules, mode = 'blur', onValidateField, onValidateForm }) {
  const [values, setValues] = useState(initialValues);
  const [results, setResults] = useState({});
  const [patterns, setPatterns] = useState([]);
  const [isSubmitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const valuesRef = useRef(values);
  const revisions = useRef({});
  const generation = useRef(0);
  const touched = useRef(new Set());
  const submitted = useRef(false);
  const rulesRef = useRef(rules);
  const options = useRef({ rules, onValidateField, onValidateForm, mode });
  options.current = { rules, onValidateField, onValidateForm, mode };

  const validateField = useCallback(async name => {
    const revision = (revisions.current[name] || 0) + 1;
    revisions.current[name] = revision;
    const epoch = generation.current;
    const value = valuesRef.current[name];
    const { rules: currentRules, onValidateField: remote } = options.current;
    if (!currentRules[name]) return null;
    let result;
    try {
      result = remote ? await remote(name, value) : await runField(value, currentRules[name]);
    } catch {
      result = { valid: false, errors: [{ code: 'unavailable', message: 'Validation is unavailable. Please try again.' }] };
    }
    if (epoch === generation.current && revisions.current[name] === revision) {
      setResults(previous => ({ ...previous, [name]: result }));
    }
    return result;
  }, []);

  useEffect(() => {
    if (rulesRef.current === rules) return;
    rulesRef.current = rules;
    generation.current++;
    setResults({});
    setPatterns([]);
    for (const name of submitted.current ? Object.keys(rules) : touched.current) void validateField(name);
  }, [rules, validateField]);

  const setValue = useCallback((name, value) => {
    revisions.current[name] = (revisions.current[name] || 0) + 1;
    generation.current++;
    valuesRef.current = { ...valuesRef.current, [name]: value };
    setValues(valuesRef.current);
    setResults(previous => { const next = { ...previous }; delete next[name]; return next; });
    setPatterns([]);
    setSubmitError('');
    if (options.current.mode === 'change') void validateField(name);
  }, [validateField]);

  const register = useCallback(name => ({
    name, value: values[name] ?? '',
    onChange: event => setValue(name, event.target.value),
    onBlur: () => { touched.current.add(name); if (options.current.mode === 'blur' || options.current.mode === 'change') void validateField(name); },
  }), [values, setValue, validateField]);

  const validateForm = useCallback(async () => {
    const epoch = ++generation.current;
    const { rules: currentRules, onValidateForm: remote } = options.current;
    const result = remote ? await remote(valuesRef.current) : await runForm(valuesRef.current, currentRules);
    if (epoch === generation.current) {
      setResults(result.fields);
      setPatterns(result.patterns || []);
    }
    return { result, current: epoch === generation.current };
  }, []);

  const handleSubmit = useCallback(onSubmit => async event => {
    event?.preventDefault?.();
    if (isSubmitting) return;
    submitted.current = true;
    setSubmitting(true);
    setSubmitError('');
    try {
      const { result, current } = await validateForm();
      if (current && result.valid) await onSubmit?.({ ...valuesRef.current }, result);
    } catch {
      setSubmitError('Could not validate the form. Please try again.');
    } finally { setSubmitting(false); }
  }, [isSubmitting, validateForm]);

  const resetForm = useCallback((nextValues = initialValues) => {
    generation.current++;
    revisions.current = {};
    touched.current.clear();
    submitted.current = false;
    valuesRef.current = { ...nextValues };
    setValues(valuesRef.current); setResults({}); setPatterns([]); setSubmitError(''); setSubmitting(false);
  }, [initialValues]);

  const errors = errorsFrom(results);
  const names = Object.keys(rules);
  return { values, errors, results, register, setValue, validateField, validateForm, handleSubmit, resetForm,
    isValid: names.length > 0 && names.every(name => results[name]?.valid === true),
    isSubmitting, submitError, patterns, hasUnusualPattern: patterns.some(p => p.unusual),
    isAiAnalysisEligible: patterns.some(p => p.eligible) };
}
