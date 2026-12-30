import type { ReactNode } from 'react';

export function WorkspaceHead({ title, subtitle, actions }: { title: string; subtitle: string; actions?: ReactNode }) {
  return (
    <div className="ws-head">
      <div className="t"><div className="eyebrow">Workspace</div><h1>{title}</h1><p>{subtitle}</p></div>
      {actions && <div className="acts">{actions}</div>}
    </div>
  );
}
