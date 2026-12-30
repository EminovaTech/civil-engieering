import type { ReactNode } from 'react';
import { Empty, ErrorState, Loading } from './states';

export interface Column<T> { header: string; cell: (row: T) => ReactNode; numeric?: boolean }

interface Props<T> {
  columns: Column<T>[];
  rows: T[] | undefined;
  error: Error | null;
  rowKey: (row: T) => string;
  onOpen?: (row: T) => void;
  empty: string;
}

/** Table with the four screen states: loading, error, empty, data. */
export function DataTable<T>({ columns, rows, error, rowKey, onOpen, empty }: Props<T>) {
  if (error) return <ErrorState error={error} />;
  if (!rows) return <Loading />;
  if (!rows.length) return <Empty>{empty}</Empty>;
  return (
    <div className="tbl-wrap">
      <table className="tbl">
        <thead><tr>{columns.map((c) => <th key={c.header} className={c.numeric ? 'r' : ''}>{c.header}</th>)}</tr></thead>
        <tbody>
          {rows.map((row) => (
            <tr
              key={rowKey(row)}
              className={onOpen ? 'row' : ''}
              tabIndex={onOpen ? 0 : undefined}
              onClick={onOpen && (() => onOpen(row))}
              onKeyDown={onOpen && ((e) => e.key === 'Enter' && onOpen(row))}
            >
              {columns.map((c) => <td key={c.header} className={c.numeric ? 'r num' : ''}>{c.cell(row)}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
