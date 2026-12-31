import React, { useCallback, useState } from 'react';
import { useIntelligentFormValidation } from '../../hooks/useIntelligentFormValidation.js';
import { api } from '../../services/api.js';
import { Icon } from '../../components/Icon.jsx';
import { Badge, PanelHeading } from '../../components/Shared.jsx';

const initial = { email: '', phone: '', username: '', fullName: '', postalCode: '', address: '', promoCode: '' };
const validSample = {
  email: 'john.doe+work@gmail.com', phone: '+1 415-555-0132', username: 'john_doe',
  fullName: 'José O’Connor', postalCode: '10001', address: 'Flat 4-B, Block C', promoCode: 'SUMMER-20',
};
const scenarios = [
  { name: 'Valid Input', kind: 'valid', category: 'Complete form', field: null, description: 'A complete form using common formats.' },
  { name: 'Invalid Email', kind: 'invalid', category: 'Email', field: 'email', values: { email: 'john.doe@@example.com' }, description: 'Two @ signs make the email invalid.' },
  { name: 'Unusual Phone Format', kind: 'invalid', category: 'Phone', field: 'phone', values: { phone: '+44 20.7946.0958' }, description: 'Dotted phone numbers may need a format review.' },
  { name: 'Postal Separator', kind: 'invalid', category: 'Postal code', field: 'postalCode', country: 'CA', values: { postalCode: 'K1A-0B1' }, description: 'Canadian postal codes normally use a space between the two parts.' },
  { name: 'Repeated Username Separator', kind: 'invalid', category: 'Username', field: 'username', values: { username: 'john..doe' }, description: 'Username separators must appear between letters or numbers.' },
  { name: 'Numeric Full Name', kind: 'invalid', category: 'Full name', field: 'fullName', values: { fullName: '123456' }, description: 'A full name must contain letters.' },
  { name: 'Incomplete Address', kind: 'invalid', category: 'Address', field: 'address', values: { address: '12/A' }, description: 'The address is too short to meet the minimum length.' },
  { name: 'Invalid Promo Symbol', kind: 'invalid', category: 'Promo code', field: 'promoCode', values: { promoCode: 'SAVE@20' }, description: 'Promo codes allow letters, numbers, hyphens and underscores.' },
  { name: 'International Name', kind: 'valid', category: 'Full name', field: 'fullName', values: { fullName: 'محمد خان' }, description: 'Unicode names are supported.' },
];
const countries = [['US', 'United States'], ['GB', 'United Kingdom'], ['CA', 'Canada'], ['PK', 'Pakistan']];
const fields = [
  ['email', 'Email', 'you@example.com', 'mail', 'email', 'Email format'],
  ['phone', 'Phone', '+44 20 7946 0958', 'phone', 'tel', 'Phone number and format'],
  ['username', 'Username', 'e.g. john.doe', 'user', 'text', 'Username characters and length'],
  ['fullName', 'Full name', 'e.g. José O’Connor', 'user', 'text', 'Name characters and length'],
  ['postalCode', 'Postal code', 'Enter a postal code', 'mail', 'text', 'Country-specific postal format'],
  ['address', 'Address', 'e.g. 12/A Main Road', 'form', 'text', 'Address format and length'],
  ['promoCode', 'Promo code', 'e.g. SAVE20', 'layers', 'text', 'Promo code characters and length'],
];

export function Playground({ rules, refresh, notify }) {
  const [country, setCountry] = useState('US');
  const [scenario, setScenario] = useState(null);
  const [checked, setChecked] = useState(false);
  const [scenarioFilter, setScenarioFilter] = useState('all');
  const [expanded, setExpanded] = useState(false);
  const validateRemote = useCallback((fieldType, value) => api('/validation/validate', { fieldType, value, country }), [country]);
  const validateForm = useCallback(values => api('/validation/validate-form', { values, country }), [country]);
  const form = useIntelligentFormValidation({ initialValues: initial, rules, onValidateField: validateRemote, onValidateForm: validateForm });
  const submit = async event => {
    await form.handleSubmit(() => notify('Form validated successfully.'))(event);
    setChecked(true);
    await refresh();
  };
  const load = sample => {
    setCountry(sample.country || 'US');
    setScenario(sample);
    setChecked(false);
    form.resetForm({ ...validSample, ...sample.values });
    notify('Sample loaded. Validate the form to see the result.');
  };
  const reset = () => { form.resetForm(); setCountry('US'); setScenario(null); setChecked(false); };
  const changeCountry = event => {
    setCountry(event.target.value);
    form.setValue('postalCode', form.values.postalCode);
    setChecked(false);
  };
  const postalExamples = { US: '10001 or 10001-1234', GB: 'SW1A 1AA', CA: 'K1A 0B1', PK: '75500' };
  const filteredScenarios = scenarios.filter(sample => scenarioFilter === 'all' || sample.kind === scenarioFilter);
  const visibleScenarios = expanded ? filteredScenarios : filteredScenarios.slice(0, 4);
  const target = fields.find(([name]) => name === scenario?.field);
  const targetResult = target ? form.results[target[0]] : null;
  return <div className="playground-grid">
    <section className="panel playground">
      <PanelHeading icon="form" title="Validation playground" description="Try realistic inputs against the active rules."/>
      <section className="scenario-picker" aria-label="Sample scenarios">
        <div className="scenario-heading">
          <div><h3>Sample scenarios</h3><p>Load an example, then validate the form.</p></div>
        </div>
        <div className="scenario-filters" role="group" aria-label="Filter scenarios">
          {[['all', 'All'], ['valid', 'Valid'], ['invalid', 'Invalid']].map(([value, label]) =>
            <button key={value} type="button" aria-pressed={scenarioFilter === value}
              onClick={() => { setScenarioFilter(value); setExpanded(false); }}>{label}</button>)}
        </div>
        <div className="scenario-grid">{visibleScenarios.map(sample =>
          <button type="button" className={`scenario-card ${scenario === sample ? 'active' : ''}`}
            aria-pressed={scenario === sample} key={sample.name} onClick={() => load(sample)}>
            <span className={`scenario-dot ${sample.kind}`} aria-hidden="true"/>
            <span><strong>{sample.name}</strong><small>{sample.category} · {sample.kind === 'valid' ? 'Valid' : 'Invalid by default'}</small></span>
          </button>)}</div>
        {filteredScenarios.length > 4 && <button className="scenario-more" type="button" onClick={() => setExpanded(!expanded)} aria-expanded={expanded}>
          {expanded ? 'Show fewer scenarios' : `View all ${filteredScenarios.length} scenarios`}
        </button>}
        {scenario && <p className="scenario-description"><strong>Loaded · {scenario.name}</strong> — {scenario.description}</p>}
      </section>
      <form onSubmit={submit} noValidate>
        <div className="fields">{fields.map(([name, label, placeholder, icon, type, rule]) => {
          const registration = form.register(name);
          const result = form.results[name];
          return <div className={`field ${name === 'postalCode' ? 'postal-field' : ''}`} key={name}>
            <label htmlFor={name}>{label} <span className="required">*</span></label>
            {name === 'postalCode' && <select aria-label="Postal country" value={country} onChange={changeCountry}>
              {countries.map(([code, name]) => <option key={code} value={code}>{name}</option>)}
            </select>}
            <div className={`input-wrap ${form.errors[name] ? 'invalid' : ''}`}><Icon name={icon} size={18}/>
              <input id={name} type={type} placeholder={name === 'postalCode' ? postalExamples[country] : placeholder} {...registration}
                onChange={event => { registration.onChange(event); setChecked(false); }}
                aria-invalid={Boolean(form.errors[name])} aria-describedby={`${name}-result`}/></div>
            <div id={`${name}-result`} className={form.errors[name] ? 'field-error' : 'rule-hint'}>
              {result ? `${result.valid ? 'Accepted' : 'Rejected'} · ${result.valid ? rule : form.errors[name]}` : name === 'postalCode' ? `Format example: ${postalExamples[country]}` : rule}
            </div>
          </div>;
        })}</div>
        {checked && scenario && <div className="notice" role="status"><Icon name="info" size={18}/>
          {targetResult ? `${target[1]} ${targetResult.valid ? 'was accepted' : 'was rejected'}. ${targetResult.valid ? target[5] + ' passed.' : form.errors[target[0]]}`
            : scenario.field ? 'Validation result unavailable.' : 'See the field results above for the current outcome.'}
        </div>}
        {form.submitError && <p role="alert" className="field-error">{form.submitError}</p>}
        {form.hasUnusualPattern && <div className="notice"><Icon name="info" size={18}/> {form.isAiAnalysisEligible ? 'A recurring pattern is ready for AI review in Patterns.' : 'An unusual format was recorded. Repeat validation to collect evidence.'}</div>}
        <div className="form-actions"><button className="primary" disabled={form.isSubmitting} type="submit">{form.isSubmitting ? 'Validating…' : 'Validate form'} <Icon name="arrow" size={17}/></button>
          <button className="secondary" type="button" onClick={reset}><Icon name="reset" size={16}/> Reset</button></div>
      </form>
    </section>
    <section className="panel pipeline">
      <PanelHeading icon="layers" title="Validation pipeline" description="How each submission is handled."/>
      <div className="steps">
        {[
          ['check','Deterministic validation','Active rules decide whether input is valid.','Always on'],
          ['chart','Pattern detection','Unusual failures are grouped by structure.','Automatic'],
          ['spark','AI recommendation','Recurring patterns can be reviewed with local AI.','On demand'],
        ].map(([icon,title,description,status], index) => <div className="step" key={title}>
          <span className={`step-icon step-${index}`}><Icon name={icon} size={19}/></span><div><strong>{title}</strong><p>{description}</p><Badge tone={index === 0 ? 'green' : 'neutral'}>{status}</Badge></div>
        </div>)}
      </div>
      <div className="pipeline-note"><Icon name="shield" size={18}/><span>Only generalized characteristics reach local AI. Rule changes require review.</span></div>
    </section>
  </div>;
}
