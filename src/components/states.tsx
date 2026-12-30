import type { ReactNode } from 'react';

export const Loading = () => <p className="state muted" role="status">Loading…</p>;

export const Empty = ({ children }: { children: ReactNode }) => <p className="state muted">{children}</p>;

export function ErrorState({ error, action }: { error: Error; action?: ReactNode }) {
  return (
    <div className="state">
      <div className="note crit" role="alert">{error.message}</div>
      {action}
    </div>
  );
}
