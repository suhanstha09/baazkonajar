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
  const color = statusColors[state];

  return (
    <span className="relative flex h-2 w-2 shrink-0">
      {(state === 'live' || state === 'error') && pulse ? (
        <span
          className={cn(
            'absolute inline-flex h-full w-full animate-ping rounded-full opacity-60',
            color,
          )}>
        />
      ) : null}
      <span
        className={cn('relative inline-flex h-2 w-2 rounded-full', color)}
      />
    </span>
  );
}

const statusColors: Record<StatusState, string> = {
  live: 'bg-emerald-400',
  idle: 'bg-zinc-500',
  error: 'bg-rose-400',
  unknown: 'bg-amber-400',
};

export type StatusState = 'live' | 'idle' | 'error' | 'unknown';

export function CodecBadge({ codec }: { codec: string }) {
  const tone =
    codec === 'h264'
      ? 'border-emerald-300 bg-emerald-100 text-emerald-300'
      : codec === 'hevc'
        ? 'border-emerald-300 bg-emerald-100 text-emerald-300'
        : 'border-zinc-300 bg-zinc-100 text-zinc-600';

  return (
    <span
      className={cn(
        'rounded border px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-wider backdrop-blur',
        tone,
      )}>
      {codecLabel(codec)}
    </span>
  );
}

export function StatTile({
  icon,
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
    <div className="rounded-xl border border-emerald-400/20 bg-emerald-400/10 p-4">
      <div className="flex items-center justify-between gap-3">
        <span className="text-[10px] font-medium uppercase tracking-[0.16em] text-emerald-300">
          {label}
        </span>
        <span
          className="flex h-7 w-7 items-center justify-center rounded-lg border border-emerald-400/20 bg-emerald-400/10">
          <Icon className="h-3.5 w-3.5" />
        </span>
      </div>
      <p className="mt-2 text-2xl font-semibold tracking-tight text-emerald-400">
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
          ? 'border-emerald-400/20 bg-emerald-400/10 text-emerald-300'
          : 'border-emerald-400/20 bg-emerald-400/10 text-emerald-300 hover:border-emerald-400/20 hover:text-emerald-200',
      )}>
      {children}
      {count !== undefined ? (
        <span
          className={cn(
            'rounded px-1 font-mono text-[10px]',
            active ? 'bg-emerald-100 text-emerald-300' : 'bg-emerald-100 text-emerald-300',
          )}>
          {count}
        </span>
      ) : null}
    </button>
  );
}

export function EmptyState({
  icon,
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
    <div className="flex flex-col items-center justify-center rounded-xl border border-emerald-400/20 bg-emerald-400/10 px-6 py-16 text-center">
      <div className="flex h-12 w-12 items-center justify-center rounded-full border border-emerald-400/20 bg-emerald-400/10">
        <Icon className="h-5 w-5 text-emerald-300" />
      </div>
      <h3 className="mt-4 text-sm font-semibold text-emerald-300">
        {title}
      </h3>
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