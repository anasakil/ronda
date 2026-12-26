import { useId, type ReactNode } from 'react';

/** One line: what is chosen on one side, the possible values on the other. */
export function Choice<T extends string | number>({ label, value, options, onChange }: {
  label: string; value: T; options: readonly [T, string][]; onChange: (v: T) => void;
}) {
  const name = useId(); // the same choice can be on screen twice, on the page and in a sheet
  return (
    <div className="row choice" role="radiogroup" aria-labelledby={`${name}l`}>
      <span id={`${name}l`}>{label}</span>
      <div className="options">
        {options.map(([v, text]) => (
          <label key={v}><input type="radio" name={name} checked={v === value} onChange={() => onChange(v)} /><span>{text}</span></label>
        ))}
      </div>
    </div>
  );
}

/** For choices that need a sentence: every option says what it does. */
export function Pick<T extends string | number>({ label, value, options, onChange }: {
  label: string; value: T; options: readonly [T, string, string][]; onChange: (v: T) => void;
}) {
  const name = useId();
  return (
    <div className="pick" role="radiogroup" aria-label={label}>
      <p>{label}</p>
      {options.map(([v, text, help]) => (
        <label key={v}><input type="radio" name={name} checked={v === value} onChange={() => onChange(v)} /><i aria-hidden="true" /><span><b>{text}</b><small>{help}</small></span></label>
      ))}
    </div>
  );
}

export const Toggle = ({ on, onChange, children }: { on: boolean; onChange: (on: boolean) => void; children: ReactNode }) => (
  <label className="row toggle"><span>{children}</span><input type="checkbox" role="switch" checked={on} onChange={(e) => onChange(e.target.checked)} /></label>
);
