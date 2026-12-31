import React from 'react';
import { Icon } from './Icon.jsx';
export function Badge({ children, tone = 'neutral' }) {
  return <span className={`badge badge-${tone}`}>{children}</span>;
}
export function Empty({ icon = 'chart', title, children }) {
  return <div className="empty"><span className="empty-icon"><Icon name={icon} size={24} /></span><strong>{title}</strong><p>{children}</p></div>;
}
export function PanelHeading({ icon, title, description, action }) {
  return <div className="panel-heading"><div className="heading-group"><span className="section-icon"><Icon name={icon} /></span><div><h2>{title}</h2>{description && <p>{description}</p>}</div></div>{action}</div>;
}
export function Metrics({ data }) {
  const items = [
    ['Validation attempts', data?.attempts, 'form', 'indigo'],
    ['Validation failures', data?.failures, 'activity', 'amber'],
    ['Unusual patterns', data?.unusualCount, 'spark', 'violet'],
    ['Recurring patterns', data?.recurringCount, 'chart', 'teal'],
  ];
  return <div className="metrics">{items.map(([label, value, icon, tone]) =>
    <div className="metric" key={label}><span className={`metric-icon ${tone}`}><Icon name={icon} size={21} /></span><div><div className="metric-value">{value ?? '—'}</div><div className="metric-label">{label}</div></div></div>)}</div>;
}
