import React from 'react';
import { fieldLabel } from '../../utils/field-label.js';
import { Badge, Empty, PanelHeading } from '../../components/Shared.jsx';
export function Patterns({ data, ai, onAnalyze, busy, compact = false }) {
  const patterns = (data?.patterns || []).filter(p => p.unusual);
  const visible = compact ? patterns.slice(0, 4) : patterns;
  return <section className="panel patterns-panel">
    <PanelHeading icon="chart" title={compact ? 'Recent unusual patterns' : 'Pattern detection'} description={compact ? 'Formats flagged by deterministic detection.' : `Similar failures are grouped by metadata. AI becomes available after ${data?.threshold ?? 3} occurrences.`}/>
    {!visible.length ? <Empty title="No unusual patterns yet">Repeat an unusual phone or postal scenario in the playground to collect evidence.</Empty> :
      <div className="pattern-list">{visible.map(p => <div className="pattern-row" key={p.id}>
        <div className="pattern-main"><strong className="capitalize">{fieldLabel(p.fieldType)} · {p.metadata.failureReason.replaceAll('_', ' ')}</strong>
          <p>{p.count} occurrence{p.count === 1 ? '' : 's'} · Length {p.metadata.lengthBucket} · {p.metadata.hasSeparators ? 'Separators present' : 'No separators'}</p>
          {!compact && <details><summary>Sanitized metadata</summary><pre>{JSON.stringify(p.metadata, null, 2)}</pre></details>}
        </div>
        <div className="row-actions"><Badge tone={p.eligible ? 'violet' : 'neutral'}>{p.eligible ? 'Recurring' : 'Collecting'}</Badge>
          {!compact && <button className="secondary" disabled={!p.eligible || !ai?.available || busy === p.id} onClick={() => onAnalyze(p.id)}>{busy === p.id ? 'Analyzing…' : 'Analyze with AI'}</button>}
          {!compact && p.eligible && !ai?.available && <small>Local AI unavailable</small>}
        </div>
      </div>)}</div>}
  </section>;
}
