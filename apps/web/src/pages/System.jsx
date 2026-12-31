import React from 'react';
import { Badge, PanelHeading } from '../components/Shared.jsx';
export function System({ health, ai, refresh }) {
  const entries = [['Backend', health?.backend === 'up'], ['Database', health?.database === 'up'],
    ['Ollama', ai?.reachable], ['Model available', ai?.modelAvailable], ['AI analysis', ai?.available]];
  return <section className="panel">
    <PanelHeading icon="activity" title="System status" description="Local service availability and integration status."
      action={<button className="secondary" onClick={refresh}>Refresh status</button>}/>
    <div className="status-list">{entries.map(([label, up]) => <div key={label}><strong>{label}</strong><Badge tone={up ? 'green' : 'neutral'}>{up ? 'Available' : 'Unavailable'}</Badge></div>)}</div>
    <p className="muted">Configured model · {ai?.model || 'qwen3.5:4b'}</p>
    {!ai?.available && <div className="notice">AI analysis is unavailable. Deterministic validation remains active.</div>}
  </section>;
}
