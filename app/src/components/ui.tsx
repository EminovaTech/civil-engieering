import type { ReactNode } from 'react';

const KIND: Record<string, string> = {
  'Approved': 'good', 'Issued': 'good', 'Issued for Tender': 'good', 'Issued for Construction': 'good', 'As-built / record': 'good', 'Implemented': 'good', 'Verified': 'good', 'Closed': 'good', 'Valid': 'good',
  'Submitted': 'info', 'In Review': 'info', 'Internal review': 'info', 'Client review': 'info', 'Impact assessed': 'info',
  'Changes Required': 'warn', 'Expiring': 'warn', 'Open': 'warn',
  'Expired': 'crit', 'Overdue': 'crit',
  'Recommended': 'good', 'Requires clarification': 'warn', 'Ineligible': 'crit', 'Approved for analysis': 'good', 'Rejected': 'crit', 'Watch': 'info', 'Clarification requested': 'warn',
  'Healthy': 'good', 'Degraded': 'warn', 'Manual': 'info', 'Evidence': 'info', 'Covered': 'good', 'Gap': 'crit', 'Needs clarification': 'warn',
  'Ready for bid': 'good', 'Conditionally ready': 'warn', 'Superseded': 'crit', 'Processing': 'info', 'Resolved': 'good', 'Awarded': 'good', 'Lost': 'neutral', 'Proposal': 'info',
  'Critical': 'crit', 'High': 'warn', 'Major': 'warn', 'Medium': 'info', 'Compliant': 'good', 'Certified': 'good', 'Paid': 'good',
};
export const Pill = ({ value, kind }: { value: string; kind?: string }) => <span className={`pill ${kind ?? KIND[value] ?? 'neutral'}`}>{value}</span>;
export const tierKind = { A: 'crit', B: 'warn', C: 'neutral' };

export const Flow = ({ steps, current }: { steps: string[]; current: string }) => (
  <div className="flow">
    {steps.map((s, i) => (
      <span key={s} style={{ display: 'contents' }}>
        <span className={`st ${i < steps.indexOf(current) ? 'done' : s === current ? 'now' : ''}`}>{s}</span>
        {i < steps.length - 1 && <span className="ar" />}
      </span>
    ))}
  </div>
);

export const Check = ({ on, label, disabled, onClick }: { on: boolean; label: string; disabled?: boolean; onClick: () => void }) => (
  <button className={`chk ${on ? 'on' : ''}`} role="checkbox" aria-checked={on} disabled={disabled} onClick={onClick}>
    <span className="box"><svg viewBox="0 0 24 24"><path d="M5 12l5 5L20 7" /></svg></span>
    <span>{label}</span>
  </button>
);

export const Kpi = ({ value, label, hint, selected, onClick }: { value: ReactNode; label: string; hint?: string; selected?: boolean; onClick?: () => void }) => (
  <button className={`kpi ${selected ? 'sel' : ''}`} aria-pressed={selected} onClick={onClick} disabled={!onClick}>
    <span className="v">{value}</span><span className="l">{label}</span>{hint && <span className="tg">{hint}</span>}
  </button>
);
