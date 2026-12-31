import React from 'react';
import { fieldLabel } from '../../utils/field-label.js';
import { Badge, Empty, PanelHeading } from '../../components/Shared.jsx';

function describeRule(rule, country) {
  if (!rule) return 'No applicable rule';
  const parts = [rule.required ? 'Required' : 'Optional'];
  const formats = {
    email: 'Email address format', username: 'Letters and numbers with . - _ separators',
    fullName: 'Unicode name characters', address: 'Address letters, numbers and common punctuation',
    promoCode: 'Letters and numbers with - _ separators',
  };
  if (formats[rule.type]) parts.push(formats[rule.type]);
  if (rule.minLength) parts.push(`Minimum ${rule.minLength} characters`);
  if (rule.maxLength) parts.push(`Maximum ${rule.maxLength} characters`);
  if (rule.type === 'phone') parts.push(rule.format === 'e164' ? 'Canonical phone format' : rule.format === 'phone-flexible' ? 'Additional separators such as dots' : 'Common phone separators');
  if (rule.type === 'postalCode') parts.push(`${country || 'US'} postal format`, rule.postalFlexibleCountries?.includes(country) ? 'Flexible separators' : 'Standard separators');
  const pattern = rule.type === 'postalCode' ? rule.postalPatterns?.[country || 'US'] : rule.pattern;
  return <>{parts.join(' · ')}{pattern && <pre>{pattern}</pre>}</>;
}

export function Recommendations({ items, onReview, busy }) {
  return <section className="panel">
    <PanelHeading icon="spark" title="AI recommendations" description="Inspect evidence and compare rules before approving changes."/>
    {!items.length ? <Empty icon="spark" title="No recommendations yet">Collect a recurring unusual pattern, then analyze it from Patterns.</Empty> :
      <div className="card-list">{items.map(rec => {
        const country = rec.evidence?.metadata?.country;
        return <article className="detail-card" key={rec.id}>
          <div className="detail-top"><strong>{fieldLabel(rec.payload.fieldType)} · {rec.payload.recommendationType.replaceAll('_',' ')}</strong><Badge tone={rec.status === 'pending' ? 'violet' : rec.status === 'approved' ? 'green' : 'neutral'}>{rec.status}</Badge></div>
          <p>{rec.payload.reason}</p>
          <div className="metadata"><span>Confidence {Math.round(rec.payload.confidence * 100)}%</span><span>Risk {rec.payload.riskLevel}</span><span>Base v{rec.baseVersion}</span></div>
          <div className="comparison">
            <div><strong>Current rule</strong><div>{describeRule(rec.currentRule, country)}</div></div>
            <div><strong>Suggested rule</strong><div>{describeRule(rec.suggestedRule, country)}</div></div>
          </div>
          {rec.evidence && <details><summary>Supporting pattern evidence</summary>
            <p>{rec.evidence.count} occurrences{country ? ` · ${country}` : ''}</p>
            <pre>{JSON.stringify(rec.evidence.metadata, null, 2)}</pre>
          </details>}
          <details><summary>Examples and safety checks</summary>
            <p>{rec.checks.regression ? 'Regression checks passed.' : 'The proposal did not pass all checks.'}</p>
            {rec.checks.errors.map(e => <p className="field-error" key={e}>{e}</p>)}
            <div className="test-cases">{rec.checks.cases.map((test, i) => <div key={i}>
              <code>{test.value}</code><Badge tone={test.passed ? 'green' : 'neutral'}>{test.actual ? 'Accepted' : 'Rejected'}{!test.passed ? ' · unexpected' : ''}</Badge>
            </div>)}</div>
          </details>
          {['pending','blocked','informational'].includes(rec.status) && <div className="form-actions">
            {rec.status === 'pending' && <button className="primary" disabled={busy === rec.id} onClick={() => onReview(rec.id, 'approve')}>Approve rule</button>}
            <button className="secondary" disabled={busy === rec.id} onClick={() => onReview(rec.id, 'reject')}>Reject</button>
          </div>}
        </article>;
      })}</div>}
  </section>;
}
