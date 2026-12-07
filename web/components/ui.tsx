import { codecLabel } from '@/lib/format';
import { ReactNode } from 'react';
export function cn(
  ...classes: Array<string | number | false | null | undefined>
): string {
  return classes.filter(Boolean).join(' ');
}

export function StatusDot({
  state,
  pulse = true,
}: {
  state: 'live' | 'idle' | 'error' | 'unknown';
  pulse?: boolean;
}) {
  const bg =
    state === 'live'
      ? 'bg-black'
      : state === 'idle'
        ? 'bg-zinc-300'
        : state === 'error'
          ? 'bg-red-400'
          : 'bg-zinc-400';

  const text =
    state === 'live'
      ? 'text-black'
      : state === 'idle'
        ? 'text-zinc-600'
        : state === 'error'
          ? 'text-white'
          : 'text-zinc-600';

  const pulseClass =
    state === 'live' || state === 'error'
      ? 'animate-pulse'
      : '';

  return (
    <span className="relative flex h-2 w-2 shrink-0">
      <span
        className={cn(
          'absolute inline-flex h-full w-full rounded-full opacity-60',
          pulseClass,
          bg,
        )}
      />
      <span
        className={cn('relative inline-flex h-2 w-2 rounded-full', text)}
      />
    </span>
  );
}

export function CodecBadge({ codec }: { codec: string }) {
  const tone =
    codec === 'h264'
      ? 'border-zinc-300 bg-zinc-100 text-zinc-800'
      : codec === 'hevc'
        ? 'border-zinc-300 bg-zinc-100 text-zinc-800'
        : 'border-zinc-300 bg-zinc-100 text-zinc-600';

  return (
    <span
      className={cn(
        'rounded border px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-wider backdrop-blur',
        tone,
      )}
    >
      {codecLabel(codec)}
    </span>
  );
}

export function StatTile({
  icon: Icon,
  label,
  value,
  hint,
  tone = 'default',
}: {
  icon: any;
  label: string;
  value: ReactNode;
  hint: string;
  tone?: 'default';
}) {
  return (
    <div className="rounded-xl border border-zinc-300 bg-zinc-100 p-4">
      <div className="flex items-center justify-between gap-3">
        <span className="text-[10px] font-medium uppercase tracking-[0.16em] text-zinc-500">
          {label}
        </span>
        <span
          className="flex h-7 w-7 items-center justify-center rounded-lg border border-zinc-300 bg-zinc-100"
        >
          <Icon className="h-3.5 w-3.5" />
        </span>
      </div>
      <p className="mt-2 text-2xl font-semibold tracking-tight text-zinc-900">
        {value}
      </p>
      <p className="mt-0.5 text-[11px] text-zinc-500">{hint}</p>
    </div>
  );
}

export function FilterChip({
  active,
  count,
  onClick,
  children,
}: {
  active: boolean;
  count?: number;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-[11px] font-medium transition',
        active
          ? 'border-zinc-300 bg-zinc-100 text-zinc-800'
          : 'border-zinc-300 bg-zinc-100 text-zinc-400 hover:border-zinc-400 hover:text-zinc-200',
      )}
    >
      {children}
      {count !== undefined ? (
        <span
          className={cn(
            'rounded px-1 font-mono text-[10px]',
            active ? 'bg-zinc-100 text-zinc-800' : 'bg-zinc-100 text-zinc-400',
          )}
        >
          {count}
        </span>
      ) : null}
    </button>
  );
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
}: {
  icon: any;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-zinc-300 bg-zinc-100 px-6 py-16 text-center">
      <div className="flex h-12 w-12 items-center justify-center rounded-full border border-zinc-300 bg-zinc-100">
        <Icon className="h-5 w-5 text-zinc-500" />
      </div>
      <h3 className="mt-4 text-sm font-semibold text-zinc-700">{title}</h3>
      <p className="mt-1 max-w-sm text-xs leading-relaxed text-zinc-500">
        {description}
      </p>
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}

export function Spinner({ className }: { className?: string }) {
  return <span className={cn('animate-spin', className)} />;
}
