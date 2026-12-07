'use client';

import { useEffect, useState } from 'react';

export function Clock() {
  const [now, setNow] = useState<Date | null>(null);

  useEffect(() => {
    setNow(new Date());
    const interval = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(interval);
  }, []);

  return (
    <span className="hidden items-center gap-2 rounded-lg border border-line bg-panel/60 px-2.5 py-1.5 font-mono text-[11px] tabular-nums text-zinc-400 md:flex">
      <span className="h-1.5 w-1.5 rounded-full bg-accent/80" />
      {now
        ? now.toLocaleTimeString([], {
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
          })
        : '--:--:--'}
    </span>
  );
}
