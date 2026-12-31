import React, { useState } from 'react';
import { fieldLabel } from '../../utils/field-label.js';
import { Badge, PanelHeading } from '../../components/Shared.jsx';
import { api } from '../../services/api.js';

function changesFrom(active, previous) {
  return [...new Set([...Object.keys(active), ...Object.keys(previous)])]
    .filter(key => JSON.stringify(active[key]) !== JSON.stringify(previous[key]))
    .map(key => `${key}: ${JSON.stringify(previous[key]) ?? 'unset'} → ${JSON.stringify(active[key]) ?? 'unset'}`);
}
function RuleHistory({ rule, onRollback, busy }) {
  const [confirm, setConfirm] = useState('');
  const [audit, setAudit] = useState(null);
  const [error, setError] = useState('');
  const active = rule.versions.find(v => v.version === rule.activeVersion);
  const load = async event => {
    if (!event.currentTarget.open || audit) return;
    try { setAudit((await api(`/rules/${rule.id}/history`)).audit); setError(''); }
    catch { setError('Could not load the audit history. Close and reopen to retry.'); }
  };
  return <details onToggle={load}><summary>Version history and comparison</summary>
    {rule.versions.map(v => {
      const changes = changesFrom(active.definition, v.definition);
      return <div className="version" key={v.id}>
        <div className="detail-top"><strong>Version {v.version} · {v.source}</strong><Badge>{v.status}</Badge></div>
        <small>{new Date(v.createdAt).toLocaleString()} · {v.approvedBy || 'System'}</small>
        <pre>{JSON.stringify(v.definition, null, 2)}</pre>
        {v.version !== rule.activeVersion && <>
          <small>Changes from this version to active</small>
          {changes.length ? <ul>{changes.map(change => <li key={change}>{change}</li>)}</ul> : <p>Definitions match.</p>}
          {confirm === v.id ? <div className="form-actions">
            <button className="primary" disabled={busy === rule.id} onClick={async () => { await onRollback(rule.id, v.version); setConfirm(''); }}>Confirm rollback</button>
            <button className="secondary" onClick={() => setConfirm('')}>Cancel</button>
          </div> : <button className="secondary" onClick={() => setConfirm(v.id)}>Restore this version</button>}
        </>}
      </div>;
    })}
    <h3>Audit events</h3>
    {error && <p className="field-error">{error}</p>}
    {audit === null ? <p>Loading audit history…</p> : audit.length ? audit.map(event =>
      <p key={event.id}>{event.action} · {event.actor} · {new Date(event.createdAt).toLocaleString()}</p>) : <p>No changes recorded yet.</p>}
  </details>;
}
export function Rules({ rules, onRollback, busy }) {
  return <section className="panel">
    <PanelHeading icon="layers" title="Rule management" description="Inspect active definitions and restore historical versions."/>
    <div className="card-list">{rules.map(rule => <article className="detail-card" key={rule.id}>
      <div className="detail-top"><strong className="capitalize">{fieldLabel(rule.fieldType)} validation</strong><Badge tone="green">Active v{rule.activeVersion}</Badge></div>
      <pre>{JSON.stringify(rule.versions.find(v => v.version === rule.activeVersion)?.definition, null, 2)}</pre>
      <RuleHistory key={rule.activeVersion} rule={rule} onRollback={onRollback} busy={busy}/>
    </article>)}</div>
  </section>;
}
