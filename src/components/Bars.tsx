export interface Bar { label: string; value: number; text?: string; color?: string }

export function Bars({ rows, max }: { rows: Bar[]; max?: number }) {
  const top = max ?? Math.max(...rows.map((r) => r.value), 1);
  return (
    <div className="bar-h">
      {rows.map((r) => (
        <div className="r" key={r.label}>
          <span className="lab" title={r.label}>{r.label}</span>
          <span className="tr"><i style={{ width: `${Math.min(100, (r.value / top) * 100)}%`, background: r.color }} /></span>
          <span className="vv">{r.text ?? r.value}</span>
        </div>
      ))}
    </div>
  );
}
