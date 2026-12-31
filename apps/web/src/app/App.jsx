import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { defaultRules } from '@ifv/validation-core';
import { api } from '../services/api.js';
import { Icon } from '../components/Icon.jsx';
import { Metrics } from '../components/Shared.jsx';
import { Playground } from '../features/form-validation/Playground.jsx';
import { Patterns } from '../features/pattern-detection/Patterns.jsx';
import { Recommendations } from '../features/ai-analysis/Recommendations.jsx';
import { Rules } from '../features/rule-management/Rules.jsx';
import { System } from '../pages/System.jsx';

const navigation = [
  { group: 'Workspace', items: [['Playground','form'], ['Patterns','chart']] },
  { group: 'Governance', items: [['Recommendations','spark'], ['Rules','layers']] },
  { group: 'System', items: [['System status','activity']] },
];
const descriptions = {
  Playground: ['Validation workspace', 'Explore deterministic validation and discover unusual input patterns.'],
  Patterns: ['Input patterns', 'Inspect recurring failures and analyze eligible patterns locally.'],
  Recommendations: ['Recommendation review', 'Review AI proposals before making any rule changes.'],
  Rules: ['Validation rules', 'Manage active rules and preserve their version history.'],
  'System status': ['System status', 'Monitor the services behind your validation workspace.'],
};
export function App() {
  const [page, setPage] = useState('Playground');
  const [data, setData] = useState(null);
  const [rules, setRules] = useState([]);
  const [recs, setRecs] = useState([]);
  const [health, setHealth] = useState(null);
  const [ai, setAi] = useState(null);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');
  const [busy, setBusy] = useState('');
  const [loading, setLoading] = useState(true);
  const notify = useCallback(message => setToast(message), []);
  const refresh = useCallback(async () => {
    try {
      const [patterns, nextRules, recommendations, status] = await Promise.all([
        api('/patterns'), api('/rules'), api('/recommendations'), api('/health'),
      ]);
      setData(patterns); setRules(previous => JSON.stringify(previous) === JSON.stringify(nextRules) ? previous : nextRules);
      setRecs(recommendations); setHealth(status); setError('');
    } catch { setError('Unable to reach the workspace API. Check that the backend and database are running.'); setHealth(null); }
    finally { setLoading(false); }
    try { setAi(await api('/health/ai')); } catch { setAi(null); }
  }, []);
  useEffect(() => { void refresh(); }, [refresh]);
  useEffect(() => { if (!toast) return; const timer = setTimeout(() => setToast(''), 3500); return () => clearTimeout(timer); }, [toast]);
  const activeRules = useMemo(() => rules.length ? Object.fromEntries(rules.map(rule => [rule.fieldType,
    rule.versions.find(v => v.version === rule.activeVersion).definition])) : defaultRules, [rules]);
  const action = async (key, path, body, message, nextPage) => {
    setBusy(key);
    try { await api(path, body); await refresh(); notify(message); if (nextPage) setPage(nextPage); }
    catch (e) { notify(e.message || 'Action failed.'); }
    finally { setBusy(''); }
  };
  return <div className="shell">
    <aside className="sidebar">
      <div className="brand"><span className="brand-mark"><Icon name="shield" size={27}/></span><div><strong>Form Validation</strong><small>AI workspace</small></div></div>
      <nav aria-label="Workspace navigation">{navigation.map(group => <div className="nav-group" key={group.group}>
        <div className="nav-label">{group.group}</div>{group.items.map(([label, icon]) =>
          <button key={label} className={`nav-item ${page === label ? 'selected' : ''}`} aria-current={page === label ? 'page' : undefined} onClick={() => setPage(label)}>
            <Icon name={icon} size={19}/><span>{label}</span></button>)}
      </div>)}</nav>
      <div className="sidebar-bottom"><span className="local-icon"><Icon name="shield" size={19}/></span><div><strong>Local workspace</strong><small>Private environment</small></div></div>
    </aside>
    <main className="main">
      <header className="topbar"><div className="breadcrumb"><span>Workspace</span><span className="slash">/</span><strong>{page}</strong></div>
        <div className="top-status"><span className={`status-dot ${health ? '' : 'offline'}`}/>{loading ? 'Connecting' : health ? 'API online' : 'API offline'}</div></header>
      <div className="content">
        <div className="page-heading"><div className="eyebrow">Intelligent Form Validation AI</div><h1>{descriptions[page][0]}</h1><p>{descriptions[page][1]}</p></div>
        {error && <div role="alert" className="notice error">{error} <button className="secondary" onClick={refresh}>Retry</button></div>}
        {page === 'Playground' && <>
          <Metrics data={data}/>
          <Playground rules={activeRules} refresh={refresh} notify={notify}/>
          <Patterns data={data} compact/>
          {!!data?.unusualCount && <button className="text-button" onClick={() => setPage('Patterns')}>View all patterns <Icon name="arrow" size={16}/></button>}
        </>}
        {page === 'Patterns' && <><Metrics data={data}/><Patterns data={data} ai={ai} busy={busy} onAnalyze={id =>
          action(id, '/ai/analyze', { patternId: id }, 'Recommendation created.', 'Recommendations')}/></>}
        {page === 'Recommendations' && <Recommendations items={recs} busy={busy} onReview={(id, decision) =>
          action(id, `/recommendations/${id}/${decision}`, {}, decision === 'approve' ? 'Rule approved and activated.' : 'Recommendation rejected.')}/>}
        {page === 'Rules' && <Rules rules={rules} busy={busy} onRollback={(id, version) =>
          action(id, `/rules/${id}/rollback`, { version }, 'Previous rule restored as a new version.')}/>}
        {page === 'System status' && <System health={health} ai={ai} refresh={refresh}/>}
      </div>
    </main>
    {toast && <div className="toast" role="status">{toast}</div>}
  </div>;
}
