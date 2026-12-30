import type { FormEvent } from 'react';

export interface Field {
  name: string;
  label: string;
  type?: 'text' | 'number' | 'date' | 'textarea' | 'file' | 'checks';
  options?: (string | [value: string, label: string])[];
  initial?: string | number;
  optional?: boolean;
  full?: boolean;
}

interface Props { fields: Field[]; submit: string; busy: boolean; onSubmit: (values: Record<string, string>, file?: File) => void }

/** A form described by its fields. Give it a new `key` to reload the initial values. */
export function Form({ fields, submit, busy, onSubmit }: Props) {
  const send = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const values: Record<string, string> = {};
    let file: File | undefined;
    for (const [name, value] of new FormData(event.currentTarget)) {
      if (value instanceof File) file = value;
      else values[name] = name in values ? `${values[name]},${value}` : value; // ticked boxes are comma-joined
    }
    onSubmit(values, file);
  };

  return (
    <form className="form" onSubmit={send}>
      {fields.map((f) => {
        const props = { name: f.name, required: !f.optional, defaultValue: f.initial };
        if (f.type === 'checks') {
          const ticked = String(f.initial ?? '').split(',');
          return (
            <fieldset key={f.name} className="field full checks">
              <legend className="small">{f.label}</legend>
              {f.options?.map((o) => {
                const [value, label] = typeof o === 'string' ? [o, o] : o;
                return <label key={value}><input type="checkbox" name={f.name} value={value} defaultChecked={ticked.includes(value)} /> {label}</label>;
              })}
            </fieldset>
          );
        }
        return (
          <label key={f.name} className={`field ${f.full ? 'full' : ''}`}>
            <span className="small">{f.label}</span>
            {f.options ? (
              <select {...props}>
                {f.optional && <option value="">—</option>}
                {f.options.map((o) => {
                  const [value, label] = typeof o === 'string' ? [o, o] : o;
                  return <option key={value} value={value}>{label}</option>;
                })}
              </select>
            ) : f.type === 'textarea' ? <textarea {...props} />
              : f.type === 'file' ? <input type="file" name={f.name} required={!f.optional} />
              : <input type={f.type ?? 'text'} {...props} />}
          </label>
        );
      })}
      <div className="full"><button className="btn pri" disabled={busy}>{submit}</button></div>
    </form>
  );
}
