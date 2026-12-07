'use client';

import {
  Activity,
  Calendar,
  Cctv,
  Database,
  Grid2X2,
  Grid3X3,
  LayoutGrid,
  Move,
  RefreshCw,
  Search,
  Server,
  ShieldCheck,
  TriangleAlert,
  Users,
  X,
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
import { formatBytes, formatUptime, formatTime, relativeTime } from '@/lib/format';
import { StatTile, StatusDot } from './ui';

export function VmsDashboard({
  health,
  nvrs,
  paths,
  cameras,
  onRefresh,
}: {
  health: HealthResponse | null;
  nvrs: Nvr[];
  paths: MediaMtxPath[];
  cameras: Camera[];
  onRefresh: () => Promise<void>;
}) {
  const [filter, setFilter] = useState('');
  const [syncing, setSyncing] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [query, setQuery] = useState('');

  const filteredPaths = useMemo(() => {
    const needle = filter.trim().toLowerCase();
    if (!needle) return paths;

    return paths.filter((path) => path.name.toLowerCase().includes(needle));
  }, [filter, paths]);

  const livePaths = paths.filter((path) => path.ready).length;
  const totalReaders = paths.reduce(
    (total, path) => total + (path.readers?.length ?? 0),
    0,
  );
  const activeCameras = cameras.filter(
    (camera) => camera.status.online === true,
  ).length;

  const runSync = async () => {
    setSyncing(true);
    setNotice(null);

    try {
      const result = await api.sync();
      setNotice(
        result.ok
          ? 'MediaMTX paths synced successfully.'
          : (result.lastSyncError ?? 'Sync failed.'),
      );
      await onRefresh();
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Sync failed.');
    } finally {
      setSyncing(false);
    }
  };

  return (
    <div className="animate-fade-up space-y-6">
      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatTile
          icon={Server}
          label="NVRs"
          value={nvrs.length}
          hint="RTSP/TCP sources"
        />
        <StatTile
          icon={Database}
          label="Configured paths"
          value={paths.length}
          hint={`${nvrs.length * 2 || 0} expected (sub + main)`}
        />
        <StatTile
          icon={Activity}
          label="Live paths"
          value={livePaths}
          hint={`${activeCameras} cameras active`}
        />
        <StatTile
          icon={Users}
          label="Viewers"
          value={totalReaders}
          hint="Active readers across paths"
        />
      </section>

      <section className="grid gap-4 lg:grid-cols-2">
        {nvrs.map((nvr) => {
          const nvrCameras = cameras.filter((camera) => camera.nvr === nvr.id);
          const active = nvrCameras.filter(
            (camera) => camera.status.online === true,
          ).length;

          return (
            <div
              key={nvr.id}
              className="rounded-xl border border-line bg-panel/70 p-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-line bg-panel-raised">
                    <Router className="h-4 w-4 text-zinc-400" />
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold text-white">
                      {nvr.name}
                    </h3>
                    <p className="font-mono text-[11px] text-zinc-500">
                      {nvr.host}:{nvr.port}
                    </p>
                  </div>
                </div>
                <span className="rounded border border-emerald-400/20 bg-emerald-400/10 px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-wider text-emerald-300">
                  {nvr.transport}
                </span>
              </div>

              <div className="mt-4 grid grid-cols-3 gap-2 border-t border-line/70 pt-3 text-xs">
                <div>
                  <p className="text-[10px] uppercase tracking-wider text-zinc-600">
                    Cameras
                  </p>
                  <p className="mt-1 font-semibold text-zinc-200">
                    {nvr.cameras}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] uppercase tracking-wider text-zinc-600">
                    Active
                  </p>
                  <p className="mt-1 font-semibold text-zinc-200">{active}</p>
                </div>
                <div>
                  <p className="text-[10px] uppercase tracking-wider text-zinc-600">
                    Transport
                  </p>
                  <p className="mt-1 font-semibold uppercase text-zinc-200">
                    RTSP
                  </p>
                </div>
              </div>
            </div>
          );
        })}

        <div className="rounded-xl border border-line bg-panel/70 p-4 lg:col-span-2">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-line bg-panel-raised">
                <ShieldCheck className="h-4 w-4 text-zinc-400" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-white">
                  MediaMTX control plane
                </h3>
                <p className="font-mono text-[11px] text-zinc-500">
                  {health?.mediamtx.api ?? '—'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <span
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium',
                  health?.mediamtx.reachable
                    ? 'border-emerald-400/20 bg-emerald-400/10 text-emerald-300'
                    : 'border-rose-400/20 bg-rose-400/10 text-rose-300',
                )}
              >
                <StatusDot
                  state={health?.mediamtx.reachable ? 'live' : 'error'}
                />
                {health?.mediamtx.reachable ? 'Reachable' : 'Unreachable'}
              </span>
              <button
                type="button"
                onClick={() => void runSync()}
                disabled={syncing}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-line bg-panel px-2.5 text-[11px] font-medium text-zinc-300 transition hover:border-zinc-700 hover:bg-panel-raised disabled:cursor-wait disabled:opacity-60"
              >
                <RefreshCw
                  className={cn('h-3.5 w-3.5', syncing && 'animate-spin')}
                />
                Sync paths
              </button>
            </div>
          </div>

          <div className="mt-4 grid gap-3 border-t border-line/70 pt-3 text-xs sm:grid-cols-3">
            <div>
              <p className="text-[10px] uppercase tracking-wider text-zinc-600">
                Last sync
              </p>
              <p className="mt-1 text-zinc-200">
                {relativeTime(health?.mediamtx.lastSync)}
              </p>
            </div>
            <div>
              <p className="text-[10px] uppercase tracking-wider text-zinc-600">
                Adapter uptime
              </p>
              <p className="mt-1 text-zinc-200">
                {health ? formatUptime(health.uptimeSeconds) : '—'}
              </p>
            </div>
            <div>
              <p className="text-[10px] uppercase tracking-wider text-zinc-600">
                Health
              </p>
              <p className="mt-1 capitalize text-zinc-200">
                {health?.status ?? 'unknown'}
              </p>
            </div>
          </div>

          {health?.mediamtx.lastSyncError ? (
            <p className="mt-3 rounded-lg border border-rose-400/20 bg-rose-400/5 px-3 py-2 text-[11px] text-rose-300">
              {health.mediamtx.lastSyncError}
            </p>
          ) : null}

          {notice ? (
            <p className="mt-3 rounded-lg border border-line bg-panel-raised px-3 py-2 text-[11px] text-zinc-300">
              {notice}
            </p>
          ) : null}
        </div>
      </section>

      <section className="overflow-hidden rounded-xl border border-line bg-panel/70">
        <div className="flex flex-col gap-3 border-b border-line px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            <HardDrive className="h-4 w-4 text-zinc-500" />
            <h3 className="text-sm font-semibold text-white">
              MediaMTX paths
            </h3>
            <span className="rounded bg-white/5 px-1.5 py-0.5 font-mono text-[10px] text-zinc-500">
              {filteredPaths.length} / {paths.length}
            </span>
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500" />
            <input
              value={filter}
              onChange={(event) => setFilter(event.target.value)}
              placeholder="Filter paths…"
              className="h-8 w-full rounded-lg border border-line bg-ink-900 pl-8 pr-8 font-mono text-[11px] text-zinc-200 placeholder:text-zinc-600 focus:border-accent/40 focus:outline-none focus:ring-2 focus:ring-accent/10"
            />
            {filter ? (
              <button
                type="button"
                onClick={() => setFilter('')}
                aria-label="Clear filter"
                className="absolute right-2 top-1/2 flex h-4 w-4 -translate-y-1/2 items-center justify-center text-zinc-500 hover:text-zinc-300"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            ) : null}
          </div>
        </div>

        <div className="max-h-[560px] overflow-auto">
          <table className="w-full min-w-[720px] border-collapse text-left text-xs">
            <thead className="sticky top-0 z-10 bg-white/5 text-[10px] uppercase tracking-wider text-zinc-500">
              <tr>
                <th className="px-4 py-2.5 font-medium">Path</th>
                <th className="px-3 py-2.5 font-medium">State</th>
                <th className="px-3 py-2.5 font-medium">Tracks</th>
                <th className="px-3 py-2.5 text-right font-medium">Readers</th>
                <th className="px-4 py-2.5 text-right font-medium">
                  Received
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line/60">
              {filteredPaths.map((path) => {
                const isMain = path.name.endsWith('_main');
                const baseName = isMain
                  ? path.name.slice(0, -'_main'.length)
                  : path.name;
                const pathState = path.ready ? 'live' : 'idle';

                return (
                  <tr
                    key={path.name}
                    className="transition hover:bg-white/[0.02]"
                  >
                    <td className="px-4 py-2">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-[11px] text-zinc-300">
                          {baseName}
                        </span>
                        <span
                          className={cn(
                            'rounded px-1 py-0.5 font-mono text-[9px] uppercase tracking-wider',
                            isMain
                              ? 'bg-violet-400/10 text-violet-300'
                              : 'bg-accent/10 text-accent',
                          )}
                        >
                          {isMain ? 'main' : 'sub'}
                        </span>
                      </div>
                    </td>
                    <td className="px-3 py-2">
                      <span
                        className={cn(
                          'inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10px] font-medium',
                          path.ready
                            ? 'border-emerald-400/20 bg-emerald-400/10 text-emerald-300'
                            : 'border-line bg-white/[0.03] text-zinc-500',
                        )}
                        <StatusDot
                          state={pathState}
                          pulse={false}
                        />
                        {pathState === 'live' ? 'Live' : 'Idle'}
                    <td className="px-3 py-2 font-mono text-[11px] text-zinc-400">
                      {path.tracks?.join(', ') || '—'}
                    </td>
                    <td className="px-3 py-2 text-right font-mono text-[11px] text-zinc-300">
                      {path.readers?.length ?? 0}
                    </td>
                    <td className="px-4 py-2 text-right font-mono text-[11px] text-zinc-400">
                      {formatBytes(path.bytesReceived)}
                    </td>
                  </tr>
                );
              })}

              {filteredPaths.length === 0 ? (
                <tr>
                  <td
                    colSpan={5}
                    className="px-4 py-12 text-center text-xs text-zinc-500"
                  >
                    No paths match this filter.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

export function VmsPage({
  health,
  nvrs,
  paths,
  cameras,
  onRefresh,
}: {
  health: HealthResponse | null;
  nvrs: Nvr[];
  paths: MediaMtxPath[];
  cameras: Camera[];
  onRefresh: () => Promise<void>;
}) {
  const [tab, setTab] = useState<'live' | 'system'>'live';
  const [query, setQuery] = useState('');
  const [notice, setNotice] = useState<string | null>(null);

  const filteredPaths = useMemo(() => {
    const needle = filter.trim().toLowerCase();
    if (!needle) return paths;

    return paths.filter((path) => path.name.toLowerCase().includes(needle));
  }, [filter, paths]);

  const livePaths = paths.filter((path) => path.ready).length;
  const totalReaders = paths.reduce(
    (total, path) => total + (path.readers?.length ?? 0),
    0,
  );
  const activeCameras = cameras.filter(
    (camera) => camera.status.online === true,
  ).length;

  const [selected, setSelected] = useState<{ camera: Camera; index: number } | null>(
    null,
  );
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [navList, setNavList] = useState<Camera[]>([]);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);

  const loadCameras = useCallback(async () => {
    const data = await api.getCameras();
    setNavList(data.cameras);
    setLastUpdated(new Date());
  }, [api]);

  useEffect(() => {
    loadCameras();
  }, [loadCameras]);

  const onCameraOpen = (camera: Camera, index: number) => {
    setSelected({ camera, index });
    setSelectedIndex(index);
  };

  const onCameraClose = () => {
    setSelected(null);
  };

  const onPrevCamera = () => {
    if (navList.length === 0) return;
    const currentIndex = navList.findIndex(
      (c) => c.id === selected?.camera.id,
    );
    const newIndex =
      (currentIndex - 1 + navList.length) % navList.length;
    onCameraOpen(navList[newIndex], newIndex);
  };

  const onNextCamera = () => {
    if (navList.length === 0) return;
    const currentIndex = navList.findIndex(
      (c) => c.id === selected?.camera.id,
    );
    const newIndex =
      (currentIndex + 1) % navList.length;
    onCameraOpen(navList[newIndex], newIndex);
  };

  return (
    <div className="min-h-screen bg-black text-zinc-900 font-sans">
      <header className="border-b border-line/60 bg-zinc-900/80 backdrop-blur-sm">
        <div className="mx-auto flex max-w-[1600px] px-4 py-3 sm:px-6 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Cctv className="h-4 w-4 text-zinc-400" />
            <h1 className="text-xl font-semibold text-zinc-200">
              Baaj Konajar
            </h1>
            <p className="text-xs text-zinc-500 hidden sm:block">
              Live surveillance console
            </p>
          </div>

          <div className="flex items-center gap-2">
            <span
              className={cn(
                'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium',
                health?.mediamtx.reachable
                  ? 'border-emerald-400/20 bg-emerald-400/10 text-emerald-300'
                  : 'border-rose-400/20 bg-rose-400/10 text-rose-300',
              )}
            >
              <StatusDot
                state={health?.mediamtx.reachable ? 'live' : 'error'}
              />
              {health?.mediamtx.reachable ? 'Reachable' : 'Unreachable'}
            </span>
            <button
              type="button"
              onClick={() => void runSync()}
              disabled={syncing}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-line bg-panel px-2.5 text-[11px] font-medium text-zinc-300 transition hover:border-zinc-700 hover:bg-panel-raised disabled:cursor-wait disabled:opacity-60"
            >
              <RefreshCw
                className={cn('h-3.5 w-3.5', syncing && 'animate-spin')}
              />
              Sync paths
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto flex max-w-[1600px] p-4 sm:px-6">
        <section className="grid gap-4 lg:grid-cols-2">
          {nvrs.map((nvr) => {
            const nvrCameras = cameras.filter((camera) => camera.nvr === nvr.id);
            const active = nvrCameras.filter(
              (camera) => camera.status.online === true,
            ).length;

            return (
              <div
                key={nvr.id}
                className="rounded-xl border border-line bg-panel/70 p-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-line bg-panel-raised">
                      <Router className="h-4 w-4 text-zinc-400" />
                    </div>
                    <div>
                      <h3 className="text-sm font-semibold text-zinc-200">
                        {nvr.name}
                      </h3>
                      <p className="font-mono text-[11px] text-zinc-500">
                        {nvr.host}:{nvr.port}
                      </p>
                    </div>
                  </div>

                  <div className="mt-2">
                    <p className="text-[10px] uppercase tracking-wider text-zinc-600">
                      Cameras
                    </p>
                    <p className="mt-1 font-semibold text-zinc-200">{active}</p>
                  </div>
                </div>
              </div>
            );
          })}

          <div className="rounded-xl border border-line bg-panel/70 p-4 lg:col-span-2">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-line bg-panel-raised">
                  <ShieldCheck className="h-4 w-4 text-zinc-400" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-zinc-200">
                    MediaMTX control plane
                  </h3>
                  <p className="font-mono text-[11px] text-zinc-500">
                    {health?.mediamtx.api ?? '—'}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <span
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium',
                    health?.mediamtx.reachable
                      ? 'border-emerald-400/20 bg-emerald-400/10 text-emerald-300'
                      : 'border-rose-400/20 bg-rose-400/10 text-rose-300',
                  )}
                >
                  <StatusDot
                    state={health?.mediamtx.reachable ? 'live' : 'error'}
                  />
                  {health?.mediamtx.reachable ? 'Reachable' : 'Unreachable'}
                </span>
                <button
                  type="button"
                  onClick={() => void runSync()}
                  disabled={syncing}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-line bg-panel px-2.5 text-[11px] font-medium text-zinc-300 transition hover:border-zinc-700 hover:bg-panel-raised disabled:cursor-wait disabled:opacity-60"
                >
                  <RefreshCw
                    className={cn('h-3.5 w-3.5', syncing && 'animate-spin')}
                  />
                  Sync paths
                </button>
              </div>
            </div>

            <div className="mt-4 grid gap-3 border-t border-line/70 pt-3 text-xs sm:grid-cols-3">
              <div>
                <p className="text-[10px] uppercase tracking-wider text-zinc-600">
                  Last sync
                </p>
                <p className="mt-1 text-zinc-200">
                  {relativeTime(health?.mediamtx.lastSync)}
                </p>
              </div>
              <div>
                <p className="text-[10px] uppercase tracking-wider text-zinc-600">
                  Adapter uptime
                </p>
                <p className="mt-1 text-zinc-200">
                  {health ? formatUptime(health.uptimeSeconds) : '—'}
                </p>
              </div>
              <div>
                <p className="text-[10px] uppercase tracking-wider text-zinc-600">
                  Health
                </p>
                <p className="mt-1 capitalize text-zinc-200">
                  {health?.status ?? 'unknown'}
                </p>
              </div>
            </div>
          </div>
        </section>

        <section className="mt-6">
          <section className="grid gap-3 sm:grid-cols-2">
            {cameras.map((camera, index) => {
              const live = camera.status.online === true;
              const idle = camera.status.online === false;

              return (
                <div
                  key={camera.id}
                  className="rounded-xl border border-line bg-panel text-left transition duration-200 hover:-translate-y-0.5 hover:border-zinc-700 hover:shadow-[0_18px_40px_-24px_rgba(0,0,0,0.9)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-300"
                >
                  <button
                    type="button"
                    onClick={() => onCameraOpen(camera, index)}
                    className="group relative w-full p-4"
                  >
                    <div className="relative aspect-video overflow-hidden">
      <div className="absolute inset-0 bg-zinc-100/20" />
      <div className="absolute inset-0 flex items-center justify-center">
        <Cctv
          className="h-14 w-14 text-zinc-400 transition duration-300 group-hover:scale-110"
          strokeWidth={1}
        />
      </div>

      <div className="absolute inset-x-0 top-0 flex items-start justify-between gap-2 p-3">
        <span
          className={cn(
            'inline-flex items-center gap-1.5 rounded-full border px-2 py-1 text-[10px] font-medium uppercase tracking-wider backdrop-blur',
            live
              ? 'border-emerald-400 bg-emerald-400/10 text-emerald-300'
              : 'border-zinc-200 bg-zinc-100 text-zinc-400',
          )}
        >
          <StatusDot
            state={live ? 'live' : idle ? 'idle' : 'unknown'}
            pulse={live}
          />
          {live ? 'Live' : idle ? 'Idle' : 'Unknown'}
        </span>

        <div className="flex items-center gap-1.5">
          {camera.ptz ? (
            <span className="inline-flex items-center gap-1 rounded border border-emerald-400 bg-emerald-400/10 px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wider text-emerald-300 backdrop-blur">
              <Move className="h-2.5 w-2.5" />
              PTZ
            </span>
          ) : null}
          <CodecBadge codec={camera.codecs.sub} />
        </div>
      </div>

      <div className="absolute inset-0 flex items-center justify-center opacity-0 transition duration-200 group-hover:opacity-100">
        <span className="flex h-12 w-12 items-center justify-center rounded-full border border-zinc-200 bg-zinc-100 shadow-sm transition group-hover:scale-105">
          <Play className="h-5 w-5 translate-x-0.5 fill-zinc-900 text-zinc-900" />
        </span>
      </div>

      <div className="absolute inset-x-0 bottom-0 bg-zinc-900/30 p-3 pt-12">
        <div className="flex items-end justify-between gap-3">
          <div className="min-w-0">
            <h3 className="truncate text-sm font-semibold text-zinc-900">
              {camera.name}
            </h3>
            <p className="mt-0.5 truncate text-[11px] text-zinc-500">
              {camera.group ?? camera.nvrName}
              {camera.status.readers > 0 ? ` · ${camera.status.readers} viewer${camera.status.readers === 1 ? '' : 's'}` : ''}
            </p>
          </div>
          <span className="shrink-0 font-mono text-[10px] text-zinc-400">
            {String(index + 1).padStart(2, '0')}
          </span>
        </div>
      </div>
    </div>

    <div className="flex items-center justify-between border-t border-line/70 px-3 py-2 text-[11px] text-zinc-500">
      <span className="inline-flex min-w-0 items-center gap-1.5">
        <Router className="h-3 w-3 shrink-0" />
        <span className="truncate">{camera.nvrName}</span>
      </span>
      <span className="inline-flex shrink-0 items-center gap-1.5 text-zinc-400 opacity-0 transition group-hover:opacity-100">
        <Maximize2 className="h-3 w-3" />
        Open
      </span>
    </div>
  );
  )}
  )}
</div>
  );
}

      <footer className="border-t border-line/60 bg-zinc-900/80">
        <div className="mx-auto flex max-w-[1600px] flex-col gap-1.5 px-4 py-5 text-[11px] text-zinc-600 sm:flex-col sm:items-center sm:justify-between sm:px-6">
          <p>
            Baaj Konajar · Node control plane · MediaMTX media server
          </p>
          <p className="font-mono">
            RTSP/TCP → WebRTC / HLS · Updated {formatTime(lastUpdated)}
          </p>
        </div>
      </footer>
    </div>
  );
}