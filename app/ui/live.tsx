'use client';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';

const GIVE_UP = 60 * 60_000;

/** Asks the server for the current queue every few seconds while someone is looking.
    After an hour without a touch it stops, so a forgotten screen signs itself out. */
export function Live({ every }: { every: number }) {
  const router = useRouter();
  useEffect(() => {
    let touched = Date.now();
    const touch = () => { touched = Date.now(); };
    const tick = () => { if (!document.hidden && Date.now() - touched < GIVE_UP) router.refresh(); };
    const timer = setInterval(tick, every * 1000);
    const back = () => { if (!document.hidden) { touch(); tick(); } };
    addEventListener('pointerdown', touch);
    addEventListener('keydown', touch);
    document.addEventListener('visibilitychange', back);
    return () => {
      clearInterval(timer);
      removeEventListener('pointerdown', touch);
      removeEventListener('keydown', touch);
      document.removeEventListener('visibilitychange', back);
    };
  }, [every, router]);
  return null;
}
