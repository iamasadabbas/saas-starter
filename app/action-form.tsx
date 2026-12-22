'use client';

import { useActionState } from 'react';
import type { FormState } from '@/lib/types';

type Props = {
  action: (state: FormState, form: FormData) => Promise<FormState>;
  label: string;
  hidden?: Record<string, string>;
  quiet?: boolean;
  className?: string;
  children?: React.ReactNode;
};

/** A form that shows the message its server action returns and blocks double submits. */
export function ActionForm({ action, label, hidden = {}, quiet, className = 'row', children }: Props) {
  const [state, submit, pending] = useActionState(action, {});
  return (
    <form action={submit}>
      {Object.entries(hidden).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <div className={className}>
        {children}
        <button className={quiet ? 'quiet' : undefined} disabled={pending}>
          {label}
        </button>
      </div>
      {state.error && <p role="alert" className="error">{state.error}</p>}
      {state.message && <p role="status" className="note">{state.message}</p>}
    </form>
  );
}
