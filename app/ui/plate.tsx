'use client';

import { useEffect, useRef } from 'react';

const SWING = [0, 5, -3.6, 2.4, -1.4, 0.7, 0];

function useSwing<T extends HTMLElement>(value: unknown) {
  const ref = useRef<T>(null);
  const swing = (push = 1) => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    ref.current?.animate(SWING.map((deg) => ({ transform: `rotate(${deg * push}deg)` })), { duration: 1700, easing: 'ease-in-out' });
  };
  useEffect(() => swing(), [value]);
  return { ref, swing };
}

/** The enamel number plate, like the house numbers in Cairo. It hangs from the sign and swings when the number changes. */
export function Plate({ label, value, lit = false, hanging = false, children }: {
  label: string; value: string; lit?: boolean; hanging?: boolean; children?: React.ReactNode;
}) {
  const { ref, swing } = useSwing<HTMLDivElement>(value);
  return (
    <div ref={ref} className={`hang${hanging ? ' chained' : ''}`}
      onPointerDown={(e) => swing(e.nativeEvent.offsetX > e.currentTarget.offsetWidth / 2 ? 1.3 : -1.3)}>
      <div className={`enamel plate${lit ? ' lit' : ''}`}>
        <p className="plate-label">{label}</p>
        <p className={`plate-value${value.length > 3 ? ' words' : ''}`} aria-live="polite">{value}</p>
        {children}
      </div>
    </div>
  );
}

/** The doctor's sign. Its gloss follows the pointer the way light slides over enamel. */
export function Sign({ name, line, children }: { name: string; line: string; children?: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  return (
    <div className="wall" onPointerMove={(e) => {
      const box = ref.current!.getBoundingClientRect();
      ref.current!.style.setProperty('--gx', `${((e.clientX - box.left) / box.width) * 100}%`);
      ref.current!.style.setProperty('--gy', `${((e.clientY - box.top) / box.height) * 100}%`);
    }}>
      <div ref={ref} className="enamel sign">
        <i className="screw" /><i className="screw" /><i className="screw" /><i className="screw" />
        <h1>{name}</h1>
        <p>{line}</p>
      </div>
      {children}
    </div>
  );
}
