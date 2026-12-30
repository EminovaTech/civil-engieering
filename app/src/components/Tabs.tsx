import { useSearchParams } from 'react-router-dom';

/** Tabs kept in the `?tab=` part of the URL. */
export function useTab<T extends string>(tabs: Record<T, string>): [T, (tab: T) => void] {
  const [params, setParams] = useSearchParams();
  const asked = params.get('tab') as T | null;
  const first = Object.keys(tabs)[0] as T;
  return [asked && asked in tabs ? asked : first, (tab) => setParams({ tab }, { replace: true })];
}

export const Tabs = <T extends string>({ tabs, current, onChange }: { tabs: Record<T, string>; current: T; onChange: (tab: T) => void }) => (
  <div className="tabs2" role="tablist">
    {(Object.keys(tabs) as T[]).map((key) => (
      <button key={key} role="tab" aria-selected={current === key} onClick={() => onChange(key)}>{tabs[key]}</button>
    ))}
  </div>
);
