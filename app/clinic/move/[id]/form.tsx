'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { moveBooking } from '@/app/actions';
import { Alert, useAction } from '@/app/ui/act';
import { useT } from '@/app/ui/lang';
import { Slots, type SlotChoice } from '@/app/ui/slots';

export function MoveForm({ id, day, slots }: { id: string; day: string; slots: SlotChoice[] }) {
  const { t } = useT();
  const router = useRouter();
  const { pending, error, run } = useAction();
  const [slot, setSlot] = useState<number | null>(null);
  return (
    <form onSubmit={(e) => { e.preventDefault(); if (slot !== null) run(() => moveBooking(id, day, slot), () => router.push(`/clinic?day=${day}`)); }}>
      <Slots slots={slots} value={slot} onPick={setSlot} />
      <Alert>{error}</Alert>
      <button className="button main" disabled={pending || slot === null} aria-busy={pending}>{t('غيّر الميعاد', 'Change the time')}</button>
      <p className="hint">{t('لينك المريض والكود زي ما هم. ابعتله الميعاد الجديد على واتساب من القائمة.', 'The patient’s link and code stay the same. Send them the new time on WhatsApp from the list.')}</p>
    </form>
  );
}
