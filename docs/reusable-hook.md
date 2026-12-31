# Reusable validation hook

```jsx
import { useIntelligentFormValidation } from './hooks/useIntelligentFormValidation.js';

const rules = {
  email: { type: 'email', required: true },
  phone: { type: 'phone', required: true, format: 'e164' },
  username: { type: 'username', required: true, minLength: 3 },
};
const initialValues = { email: '', phone: '', username: '' };

function ContactForm() {
  const { register, errors, handleSubmit, isSubmitting, resetForm } =
    useIntelligentFormValidation({ initialValues, rules, mode: 'blur' });
  return <form onSubmit={handleSubmit(values => console.log('Validated'))}>
    <label>Email <input {...register('email')} /></label>
    {errors.email && <span role="alert">{errors.email}</span>}
    <label>Phone <input {...register('phone')} /></label>
    {errors.phone && <span role="alert">{errors.phone}</span>}
    <label>Username <input {...register('username')} /></label>
    {errors.username && <span role="alert">{errors.username}</span>}
    <button disabled={isSubmitting}>Submit</button>
    <button type="button" onClick={() => resetForm()}>Reset</button>
  </form>;
}
```

Keep `rules` and `initialValues` stable across renders. The hook also exposes `values`, `setValue`, `validateField`, `validateForm`, `results`, `isValid`, `submitError`, `patterns`, `hasUnusualPattern` and `isAiAnalysisEligible`. Validation modes are `blur`, `change` and `submit`. Custom `validate` functions can return true, an error string, or a promise. Supply `onValidateField(name, value)` and `onValidateForm(values)` for authoritative remote validation, as the playground does. These callbacks return the core result shapes. Dynamic patterns require a safe evaluator, so use the backend callback for rules containing patterns. Rule changes revalidate touched or previously submitted fields. Stale asynchronous results are discarded.
