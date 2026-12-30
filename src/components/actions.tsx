import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api, type Action, type StoredFile } from '../api/client';

/** `file` is uploaded first and referenced as `fileId` in the body. */
interface Change { path: string; method?: 'POST' | 'PUT' | 'PATCH'; body?: Record<string, unknown>; version?: number; file?: File }

/** Sends a change, then reloads what is on screen (also after a refusal, to show the current state). */
export function useChange() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ path, method = 'POST', body, version, file }: Change) => {
      const stored = file && (await api<StoredFile>(`/files?name=${encodeURIComponent(file.name)}`, { method: 'POST', body: file }));
      return api(path, { method, body: stored ? { ...body, fileId: stored.id } : body, version });
    },
    onSettled: () => queryClient.invalidateQueries(),
  });
}

export const ChangeError = ({ error }: { error: Error | null }) =>
  error && <div className="note crit" role="alert">{error.message}</div>;

const PRIMARY = ['approve-bid', 'record-award', 'create-project', 'Approved for analysis', 'advance', 'screen', 'assess', 'implement', 'verify', 'treatment-verified', 'approve', 'pass', 'submit', 'start-review', 'resubmit', 'issue', 'submit-internal', 'issue-tender'];

/** Buttons for the actions the API offers, with the reasons why some are blocked. */
export function ActionBar({ actions, busy, onRun }: { actions: Action[]; busy: boolean; onRun: (name: string) => void }) {
  if (!actions.length) return <span className="small muted">Read-only: no action in this state.</span>;
  // Actions blocked for the same reasons share one note.
  const notes = new Map<string, { labels: string[]; blockers: Action['blockers'] }>();
  for (const a of actions.filter((a) => !a.allowed)) {
    const key = a.blockers.map((b) => b.code + b.message).join('|');
    const note = notes.get(key) ?? { labels: [], blockers: a.blockers };
    note.labels.push(a.label);
    notes.set(key, note);
  }
  return (
    <div className="actions">
      {[...notes].map(([key, note]) => (
        <div className="note crit" key={key}>
          <b>{note.labels.join(', ')}: blocked.</b>
          <ul>{note.blockers.map((b) => <li key={b.code}>{b.message}</li>)}</ul>
        </div>
      ))}
      <div className="btn-row">
        {actions.map((a) => (
          <button key={a.name} className={`btn ${PRIMARY.includes(a.name) ? 'pri' : ''}`} disabled={!a.allowed || busy} onClick={() => onRun(a.name)}>
            {a.label}
          </button>
        ))}
      </div>
    </div>
  );
}
