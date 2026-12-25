'use client';

import { useRouter } from 'next/navigation';
import { useRef, useState, useTransition } from 'react';
import type { Result } from '@/app/actions';
import { useT } from './lang';

/** Runs an action and gives its error back. A refused action usually means the page is out of date, so it reloads the data. */
export function useAction() {
  const [pending, start] = useTransition();
  const [error, setError] = useState('');
  const router = useRouter();
  const run = <T extends object>(work: () => Promise<Result<T> | void>, then?: (result: { ok: true } & T) => void) =>
    start(async () => {
      const result = await work();
      if (!result) return;
      setError(result.ok ? '' : result.error);
      if (result.ok) then?.(result);
      else if (result.code === 'changed' || result.code === 'taken') router.refresh();
    });
  return { pending, error, setError, run };
}

export const Alert = ({ children }: { children: React.ReactNode }) => (children ? <p role="alert" className="error">{children}</p> : null);

export function Act({ run: work, ask, className, children }: {
  run: () => Promise<Result | void>; ask?: string; className?: string; children: React.ReactNode;
}) {
  const { t } = useT();
  const { pending, error, run } = useAction();
  const box = useRef<HTMLDialogElement>(null);
  return (
    <>
      <button type="button" className={className} disabled={pending} aria-busy={pending} onClick={() => (ask ? box.current?.showModal() : run(work))}>
        {children}
      </button>
      <Alert>{error}</Alert>
      {ask && (
        <dialog ref={box} aria-label={ask} onClick={(e) => { if (e.target === box.current) box.current?.close(); }}>
          <h2>{ask}</h2>
          <div className="actions">
            <button type="button" className="button main" onClick={() => { box.current?.close(); run(work); }}>{children}</button>
            <button type="button" className="button" onClick={() => box.current?.close()}>{t('رجوع', 'Back')}</button>
          </div>
        </dialog>
      )}
    </>
  );
}
