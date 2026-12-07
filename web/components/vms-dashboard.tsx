'use client';

import {
  Activity,
  Cctv,
  Grid2X2,
  Grid3X3,
  LayoutGrid,
  Move,
  RefreshCw,
  Search,
  ServerCog,
  ShieldCheck,
  TriangleAlert,
  X,
  type LucideIcon,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import type {
  Camera,
  HealthResponse,
  MediaMtxPath,
  Nvr,
} from '@/lib/types';
import { api } from '@/lib/api';
import { cn } from '@/lib/cn';
import { formatTime } from '@/lib/format';
import { CameraCard } from './camera-card';
import { CameraPlayer } from './camera-player';
import { Clock } from './clock';
import { SystemView } from './system-view';
import { EmptyState, FilterChip, StatTile, StatusDot } from './ui';

type Tab = 'live' | 'system';
type Density = 2 | 3 | 4;

function TabButton({
  active,
  onClick,
  icon: Icon,
  children,
}: {
  active: boolean;
  onClick: () => void;
  icon: LucideIcon;
  children: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={children}
      className={cn(
        'inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-[11px] font-medium transition',
        active
          ? 'bg-white/10 text-white shadow-sm'
          : 'text-zinc-500 hover:text-zinc-300',
      )}
    >
      <Icon className="h-3.5 w-3.5" />
      <span className="hidden sm:inline">{children}</span>
    </button>
  );
}

export function VmsDashboard() {
  const [tab, setTab] = useState<Tab>('live');
  const [cameras, setCameras] = useState<Camera[]>([]);
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [nvrs, setNvrs] = useState<Nvr[]>([]);
  const [paths, setPaths] = useState<MediaMtxPath[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);

  const [query, setQuery] = useState('');
  const [group, setGroup] = useState('all');
  const [onlyPtz, setOnlyPtz] = useState(false);
  const [density, setDensity] = useState<Density>(3);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const load = useCallback(
    async (mode: 'initial' | 'manual' | 'auto' = 'auto') => {
      if (mode !== 'auto') setRefreshing(true);

      try {
        const [camerasResult, healthResult, nvrsResult, pathsResult] =
          await Promise.allSettled([
            api.cameras(),
            api.health(),
            api.nvrs(),
            api.paths(),
          ]);

        if (camerasResult.status === 'fulfilled') {
          setCameras(camerasResult.value.cameras);
        }
        if (healthResult.status === 'fulfilled') {
          setHealth(healthResult.value);
        }
        if (nvrsResult.status === 'fulfilled') {
          setNvrs(nvrsResult.value);
        }
        if (pathsResult.status === 'fulfilled') {
          setPaths(pathsResult.value);
        }

        if (camerasResult.status === 'rejected') {
          setError(
            camerasResult.reason instanceof Error
              ? camerasResult.reason.message
              : String(camerasResult.reason),
          );
        } else if (healthResult.status === 'rejected') {
          setError(
            healthResult.reason instanceof Error
              ? healthResult.reason.message
              : String(healthResult.reason),
          );
        } else {
          setError(null);
          setLastUpdated(new Date());
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [],
  );

  useEffect(() => {
    void load('initial');
    const interval = window.setInterval(() => void load('auto'), 15_000);
    const onFocus = () => void load('auto');

    window.addEventListener('focus', onFocus);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener('focus', onFocus);
    };
  }, [load]);

  const groups = useMemo(() => {
    const counts = new Map<string, number>();
    for (const camera of cameras) {
      const key = camera.group ?? camera.nvrName;
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }

    return Array.from(counts, ([name, count]) => ({ name, count })).sort(
      (left, right) => left.name.localeCompare(right.name),
    );
  }, [cameras]);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();

    return cameras.filter((camera) => {
      if (group !== 'all' && (camera.group ?? camera.nvrName) !== group) {
        return false;
      }
      if (onlyPtz && !camera.ptz) {
        return false;
      }
      if (!needle) {
        return true;
      }

      return [camera.name, camera.id, camera.group, camera.nvrName]
        .filter(Boolean)
        .some((value) => value!.toLowerCase().includes(needle));
    });
  }, [cameras, group, onlyPtz, query]);

  const selected = useMemo(
    () => cameras.find((camera) => camera.id === selectedId) ?? null,
    [cameras, selectedId],
  );

  const navList = useMemo(() => {
    if (filtered.some((camera) => camera.id === selectedId)) {
      return filtered;
    }
    return cameras;
  }, [cameras, filtered, selectedId]);

  const selectedIndex = navList.findIndex(
    (camera) => camera.id === selectedId,
  );
  const previousCamera =
    selectedIndex > 0 ? navList[selectedIndex - 1] : undefined;
  const nextCamera =
    selectedIndex >= 0 && selectedIndex < navList.length - 1
      ? navList[selectedIndex + 1]
      : undefined;

  const healthy = health?.status === 'ok' && health.mediamtx.reachable;
  const onlineCount = health?.cameras.online ?? null;
  const ptzCount = cameras.filter((camera) => camera.ptz).length;

  const gridClass = cn(
    'grid grid-cols-1 gap-4',
    density === 2 && 'sm:grid-cols-2',
    density === 3 && 'sm:grid-cols-2 xl:grid-cols-3',
    density === 4 && 'sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4',
  );

  return (
    <div className="relative min-h-screen">
      <div
        aria-hidden
        className="pointer-events-none fixed inset-0 -z-10 bg-[radial-gradient(circle_at_15%_0%,rgba(34,211,238,0.07),transparent_42%),radial-gradient(circle_at_85%_8%,rgba(139,92,246,0.06),transparent_40%)]"
      />

      <header className="sticky top-0 z-30 border-b border-line/80 bg-ink-950/85 backdrop-blur-xl">
        <div className="mx-auto flex max-w-[1600px] flex-wrap items-center gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="relative flex h-9 w-9 items-center justify-center rounded-xl border border-accent/20 bg-accent/10">
              <Cctv className="h-4 w-4 text-accent" />
              <span className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full border-2 border-ink-950 bg-emerald-400" />
            </div>
            <div>
              <h1 className="text-sm font-semibold tracking-tight text-white sm:text-base">
                Baaj Konajar
              </h1>
              <p className="hidden text-[10px] uppercase tracking-[0.18em] text-zinc-500 sm:block">
                Live surveillance console
              </p>
            </div>
          </div>

          <div className="ml-1 flex items-center rounded-lg border border-line bg-panel p-0.5">
            <TabButton
              active={tab === 'live'}
              onClick={() => setTab('live')}
              icon={Cctv}
            >
              Live
            </TabButton>
            <TabButton
              active={tab === 'system'}
              onClick={() => setTab('system')}
              icon={ServerCog}
            >
              System
            </TabButton>
          </div>

          <div className="ml-auto flex items-center gap-2">
            <Clock />

            <button
              type="button"
              onClick={() => setTab('system')}
              className={cn(
                'hidden items-center gap-2 rounded-full border px-3 py-1.5 text-[11px] font-medium transition sm:flex',
                healthy
                  ? 'border-emerald-400/20 bg-emerald-400/5 text-emerald-300 hover:bg-emerald-400/10'
                  : 'border-amber-400/20 bg-amber-400/5 text-amber-300 hover:bg-amber-400/10',
              )}
            >
              <StatusDot state={healthy ? 'live' : 'error'} />
              {healthy ? 'Healthy' : health ? 'Degraded' : 'Connecting'}
            </button>

            <button
              type="button"
              onClick={() => void load('manual')}
              disabled={refreshing}
              aria-label="Refresh data"
              title="Refresh data"
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-line bg-panel text-zinc-400 transition hover:border-zinc-700 hover:text-zinc-200 disabled:cursor-wait disabled:opacity-60"
            >
              <RefreshCw
                className={cn('h-3.5 w-3.5', refreshing && 'animate-spin')}
              />
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1600px] px-4 pb-16 pt-6 sm:px-6">
        {error ? (
          <div className="mb-5 flex items-start gap-3 rounded-xl border border-rose-400/20 bg-rose-400/5 px-4 py-3">
            <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0 text-rose-300" />
            <div className="min-w-0 flex-1">
              <p className="text-xs font-medium text-rose-200">
                Adapter connection problem
              </p>
              <p className="mt-0.5 truncate text-[11px] text-rose-300/80">
                {error}
              </p>
            </div>
            <button
              type="button"
              onClick={() => void load('manual')}
              className="shrink-0 rounded-lg border border-rose-400/20 bg-rose-400/10 px-2.5 py-1 text-[11px] font-medium text-rose-200 transition hover:bg-rose-400/15"
            >
              Retry
            </button>
          </div>
        ) : null}

        {tab === 'live' ? (
          <div className="animate-fade-up">
            <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <StatTile
                icon={Cctv}
                label="Cameras"
                value={loading ? '—' : cameras.length}
                hint={`${nvrs.length} NVR${nvrs.length === 1 ? '' : 's'} connected`}
              />
              <StatTile
                icon={Activity}
                label="Live streams"
                value={loading ? '—' : (onlineCount ?? 0)}
                hint={`of ${cameras.length} configured · on demand`}
                tone={(onlineCount ?? 0) > 0 ? 'emerald' : 'default'}
              />
              <StatTile
                icon={Move}
                label="PTZ cameras"
                value={loading ? '—' : ptzCount}
                hint="Motorized controls"
                tone="violet"
              />
              <StatTile
                icon={ShieldCheck}
                label="MediaMTX"
                value={
                  loading
                    ? '—'
                    : health?.mediamtx.reachable
                      ? 'Online'
                      : 'Offline'
                }
                hint={
                  health?.mediamtx.lastSync
                    ? `Synced ${formatTime(new Date(health.mediamtx.lastSync))}`
                    : 'Awaiting first sync'
                }
                tone={health?.mediamtx.reachable ? 'emerald' : 'amber'}
              />
            </section>

            <section className="mt-5 flex flex-col gap-3 rounded-xl border border-line bg-panel/60 p-3 lg:flex-row lg:items-center">
              <div className="relative min-w-0 flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
                <input
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Search cameras, groups, NVRs…"
                  className="h-9 w-full rounded-lg border border-line bg-ink-900 pl-9 pr-9 text-sm text-zinc-200 placeholder:text-zinc-600 focus:border-accent/40 focus:outline-none focus:ring-2 focus:ring-accent/10"
                />
                {query ? (
                  <button
                    type="button"
                    onClick={() => setQuery('')}
                    aria-label="Clear search"
                    className="absolute right-2 top-1/2 flex h-5 w-5 -translate-y-1/2 items-center justify-center rounded text-zinc-500 hover:text-zinc-300"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                ) : null}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <FilterChip
                  active={group === 'all' && !onlyPtz}
                  count={cameras.length}
                  onClick={() => {
                    setGroup('all');
                    setOnlyPtz(false);
                  }}
                >
                  All
                </FilterChip>
                {groups.map((item) => (
                  <FilterChip
                    key={item.name}
                    active={group === item.name && !onlyPtz}
                    count={item.count}
                    onClick={() => {
                      setGroup(item.name);
                      setOnlyPtz(false);
                    }}
                  >
                    {item.name}
                  </FilterChip>
                ))}
                <FilterChip
                  active={onlyPtz}
                  count={ptzCount}
                  onClick={() => setOnlyPtz((value) => !value)}
                >
                  <Move className="h-3 w-3" />
                  PTZ
                </FilterChip>
              </div>

              <div className="hidden items-center gap-1 rounded-lg border border-line bg-ink-900 p-1 lg:flex">
                {(
                  [
                    { value: 2, icon: Grid2X2, label: 'Two columns' },
                    { value: 3, icon: Grid3X3, label: 'Three columns' },
                    { value: 4, icon: LayoutGrid, label: 'Four columns' },
                  ] as const
                ).map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => setDensity(option.value)}
                    aria-label={option.label}
                    title={option.label}
                    className={cn(
                      'flex h-7 w-7 items-center justify-center rounded-md transition',
                      density === option.value
                        ? 'bg-white/10 text-white'
                        : 'text-zinc-500 hover:text-zinc-300',
                    )}
                  >
                    <option.icon className="h-3.5 w-3.5" />
                  </button>
                ))}
              </div>
            </section>

            <div className="mt-4 flex items-center justify-between gap-3 px-1">
              <p className="text-[11px] text-zinc-500">
                Showing{' '}
                <span className="font-medium text-zinc-300">
                  {filtered.length}
                </span>{' '}
                of {cameras.length} cameras
              </p>
              <p className="hidden items-center gap-1.5 text-[11px] text-zinc-600 sm:flex">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400/70" />
                Streams start on demand
              </p>
            </div>

            <section className="mt-2">
              {loading ? (
                <div className={gridClass}>
                  {Array.from({ length: 6 }).map((_, index) => (
                    <div
                      key={index}
                      className="overflow-hidden rounded-xl border border-line bg-panel"
                    >
                      <div className="aspect-video animate-pulse bg-white/[0.03]" />
                      <div className="border-t border-line px-3 py-2.5">
                        <div className="h-3 w-1/3 animate-pulse rounded bg-white/5" />
                      </div>
                    </div>
                  ))}
                </div>
              ) : filtered.length > 0 ? (
                <div className={gridClass}>
                  {filtered.map((camera, index) => (
                    <CameraCard
                      key={camera.id}
                      camera={camera}
                      index={index}
                      onOpen={() => setSelectedId(camera.id)}
                    />
                  ))}
                </div>
              ) : (
                <EmptyState
                  icon={Search}
                  title="No cameras match"
                  description="Try a different search term or clear the group and PTZ filters."
                  action={
                    <button
                      type="button"
                      onClick={() => {
                        setQuery('');
                        setGroup('all');
                        setOnlyPtz(false);
                      }}
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-line bg-panel px-3 text-[11px] font-medium text-zinc-200 transition hover:border-zinc-700 hover:bg-panel-raised"
                    >
                      <X className="h-3.5 w-3.5" />
                      Clear filters
                    </button>
                  }
                />
              )}
            </section>
          </div>
        ) : (
          <SystemView
            health={health}
            nvrs={nvrs}
            paths={paths}
            cameras={cameras}
            onRefresh={() => load('manual')}
          />
        )}
      </main>

      <footer className="border-t border-line/60">
        <div className="mx-auto flex max-w-[1600px] flex-col gap-1.5 px-4 py-5 text-[11px] text-zinc-600 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <p>
            Baaj Konajar · Node control plane · MediaMTX media server
          </p>
          <p className="font-mono">
            RTSP/TCP → WebRTC / HLS · Updated {formatTime(lastUpdated)}
          </p>
        </div>
      </footer>

      {selected ? (
        <CameraPlayer
          camera={selected}
          position={{
            index: Math.max(selectedIndex, 0),
            total: navList.length,
          }}
          onClose={() => setSelectedId(null)}
          onPrev={
            previousCamera
              ? () => setSelectedId(previousCamera.id)
              : undefined
          }
          onNext={
            nextCamera ? () => setSelectedId(nextCamera.id) : undefined
          }
        />
      ) : null}
    </div>
  );
}
