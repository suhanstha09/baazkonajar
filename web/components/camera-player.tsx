'use client';

import type Hls from 'hls.js';
import {
  Camera as CameraIcon,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Info,
  Loader2,
  Maximize2,
  Minimize2,
  Move,
  RefreshCw,
  TriangleAlert,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type { Camera } from '@/lib/types';
import { cn } from '@/lib/cn';
import { codecLabel } from '@/lib/format';
import { canPlayHevc, canPlayNativeHls, resolveMediaUrl } from '@/lib/stream';

type Quality = 'sub' | 'main';
type Protocol = 'auto' | 'webrtc' | 'hls';
type Phase = 'connecting' | 'playing' | 'error' | 'unsupported';

interface WhepSession {
  pc: RTCPeerConnection;
  close: () => void;
}

function waitForIceGathering(
  pc: RTCPeerConnection,
  timeoutMs = 1500,
): Promise<void> {
  if (pc.iceGatheringState === 'complete') {
    return Promise.resolve();
  }

  return new Promise((resolve) => {
    let settled =
      false;

    const finish = () => {
      if (settled) return;
      settled = true;
      pc.removeEventListener('icegatheringstatechange', check);
      window.clearTimeout(timer);
      resolve();
    };

    const check = () => {
      if (pc.iceGatheringState === 'complete') finish();
    };

    const timer = window.setTimeout(finish, timeoutMs);
    pc.addEventListener('icegatheringstatechange', check);
  });
}

function waitForTrack(
  pc: RTCPeerConnection,
  timeoutMs = 5000,
): Promise<void> {
  return new Promise((resolve) => {
    let settled = false;

    const finish = () => {
      if (settled) return;
      settled = true;
      pc.removeEventListener('track', finish);
      window.clearTimeout(timer);
      resolve();
    };

    const timer = window.setTimeout(finish, timeoutMs);
    pc.addEventListener('track', finish);
  });
}

async function connectWhep(
  video: HTMLVideoElement,
  url: string,
): Promise<WhepSession> {
  const pc = new RTCPeerConnection({ iceServers: [] });
  const media = new MediaStream();
  video.srcObject = media;

  pc.addEventListener('track', (event) => {
    const tracks =
      event.streams.length > 0 ? event.streams[0].getTracks() : [event.track];

    for (const track of tracks) {
      if (!media.getTracks().some((item) => item.id === track.id)) {
        media.addTrack(track);
      }
    }
  });

  pc.addTransceiver('video', { direction: 'recvonly' });
  pc.addTransceiver('audio', { direction: 'recvonly' });

  const offer = await pc.createOffer();
  await pc.setLocalDescription(offer);
  await waitForIceGathering(pc);

  const response = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/sdp' },
    body: pc.localDescription?.sdp ?? offer.sdp,
  });

  if (!response.ok) {
    pc.close();
    throw new Error(`WebRTC negotiation failed (${response.status})`);
  }

  const answer = await response.text();
  await pc.setRemoteDescription({ type: 'answer', sdp: answer });
  await waitForTrack(pc);
  await video.play();

  const location = response.headers.get('location');

  return {
    pc,
    close: () => {
      pc.close();
      if (location) {
        try {
          const sessionUrl = new URL(location, url).toString();
          void fetch(sessionUrl, { method: 'DELETE' }).catch(() => {});
        } catch {
          // Ignore malformed session URLs.
        }
      }
    },
  };
}

function ControlButton({
  label,
  onClick,
  active,
  disabled,
  children,
}: {
  label: string;
  onClick?: () => void;
  active?: boolean;
  disabled?: boolean;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      onClick={onClick}
      disabled={disabled}
      className={cn(
        'flex h-8 w-8 items-center justify-center rounded-lg border transition',
        active
          ? 'border-emerald-400 bg-emerald-400/10 text-emerald-300'
          : 'border-emerald-400 text-emerald-300 hover:border-emerald-400 hover:bg-emerald-400 hover:text-emerald-200',
        disabled && 'cursor-not-allowed opacity-35 hover:border-transparent hover:bg-transparent hover:text-emerald-400',
      )}
    >
      {children}
    </button>
  );
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <span className="text-[10px] uppercase tracking-wider text-emerald-300">
        {label}
      </span>
      <p className="truncate font-mono text-[11px] text-zinc-400" title={value}>
        {value}
      </p>
    </div>
  );
}

export function CameraPlayer({
  camera,
  onClose,
  onPrev,
  onNext,
  position,
}: {
  camera: Camera;
  onClose: () => void;
  onPrev?: () => void;
  onNext?: () => void;
  position: { index: number; total: number };
}) {
  const [quality, setQuality] = useState<Quality>('sub');
  const [protocol, setProtocol] = useState<Protocol>('auto');
  const [phase, setPhase] = useState<Phase>('connecting');
  const [errorDetail, setErrorDetail] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const [muted, setMuted] = useState(true);
  const [resolution, setResolution] = useState('');
  const [showInfo, setShowInfo] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [attempt, setAttempt] = useState(0);

  const videoRef = useRef<HTMLVideoElement>(null);
  const shellRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const noticeTimer = useRef<number | undefined>(undefined);

  const stream = camera.streams[quality];
  const codec = camera.codecs[quality];

  const flash = useCallback((text: string) => {
    setNotice(text);
    window.clearTimeout(noticeTimer.current);
    noticeTimer.current = window.setTimeout(() => setNotice(null), 3000);
  }, []);

  useEffect(() => {
    return () => window.clearTimeout(noticeTimer.current);
  }, []);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    let disposed = false;
    let cleanup: (() => void) | undefined;
    let hls: Hls | null = null;

    setPhase('connecting');
    setErrorDetail('');
    setResolution('');
    video.muted = true;

    const onPlaying = () => setPhase('playing');
    const onMetadata = () => {
      if (video.videoWidth > 0) {
        setResolution(`${video.videoWidth} × ${video.videoHeight}`);
      }
    };
    const onError = () => {
      if (!disposed) {
        setPhase('error');
        setErrorDetail('The stream stopped unexpectedly.');
      }
    };

    video.addEventListener('playing', onPlaying);
    video.addEventListener('loadedmetadata', onMetadata);
    video.addEventListener('error', onError);

    const startHls = async () => {
      video.srcObject = null;

      if (
        codec === 'hevc' &&
        !canPlayNativeHls(video) &&
        !canPlayHevc()
      ) {
        setPhase('unsupported');
        setErrorDetail(
          'This browser cannot decode H.265/HEVC. Safari supports it natively; Chrome and Edge need OS-level HEVC support.',
        );
        return;
      }

      const url = resolveMediaUrl(stream.hls);

      if (canPlayNativeHls(video)) {
        video.src = url;
        video.load();
        void video.play().catch(() => {
          if (!disposed) {
            setPhase('error');
            setErrorDetail('Autoplay was blocked. Press retry to start playback.');
          }
        });
        return;
      }

      const HlsModule = (await import('hls.js')).default;
      if (disposed) return;

      if (!HlsModule.isSupported()) {
        setPhase('unsupported');
        setErrorDetail('HLS playback is not supported in this browser.');
        return;
      }

      hls = new HlsModule({
        lowLatencyMode: true,
        backBufferLength: 30,
        maxBufferLength: 12,
      });
      hls.loadSource(url);
      hls.attachMedia(video);
      hls.on(HlsModule.Events.MANIFEST_PARSED, () => {
        void video.play().catch(() => {
          if (!disposed) {
            setPhase('error');
            setErrorDetail(
              'Autoplay was blocked. Press retry to start playback.',
            );
          }
        });
      });
      hls.on(HlsModule.Events.ERROR, (_event, data) => {
        if (!data.fatal || disposed) return;
        setPhase('error');
        setErrorDetail(`HLS error: ${data.details}`);
        hls?.destroy();
        hls = null;
      });

      cleanup = () => {
        hls?.destroy();
        hls = null;
      };
    };

    const start = async () => {
      const preferWebrtc =
        protocol === 'webrtc' || (protocol === 'auto' && codec === 'h264');

      if (preferWebrtc) {
        try {
          const session = await connectWhep(
            video,
            resolveMediaUrl(stream.whep),
          );

          if (disposed) {
            session.close();
            return;
          }

          cleanup = () => session.close();
          return;
        } catch (error) {
          if (disposed) return;

          if (protocol === 'webrtc') {
            setPhase('error');
            setErrorDetail(
              error instanceof Error
                ? error.message
                : 'WebRTC negotiation failed.',
            );
            return;
          }
          // In auto mode, fall back to HLS.
        }
      }

      await startHls();
    };

    void start();

    return () => {
      disposed = true;
      video.removeEventListener('playing', onPlaying);
      video.removeEventListener('loadedmetadata', onMetadata);
      video.removeEventListener('error', onError);
      cleanup?.();
      video.srcObject = null;
      video.removeAttribute('src');
      video.load();
    };
  }, [attempt, camera.id, codec, protocol, quality, stream.hls, stream.whep]);

  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.muted = muted;
    }
  }, [muted]);

  useEffect(() => {
    const onChange = () =>
      setIsFullscreen(document.fullscreenElement === shellRef.current);
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);

  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeRef.current?.focus();
    return () => {
      document.body.style.overflow = previous;
    };
  }, []);

  const toggleFullscreen = useCallback(async () => {
    const shell = shellRef.current;
    if (!shell) return;

    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else {
        await shell.requestFullscreen();
      }
    } catch {
      // Fullscreen can be rejected by the browser.
    }
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        if (document.fullscreenElement) return;
        onClose();
      } else if (event.key === 'ArrowLeft' && onPrev) {
        event.preventDefault();
        onPrev();
      } else if (event.key === 'ArrowRight' && onNext) {
        event.preventDefault();
        onNext();
      } else if (event.key.toLowerCase() === 'm') {
        setMuted((value) => !value);
      } else if (event.key.toLowerCase() === 'f') {
        void toggleFullscreen();
      }
    };

    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, onNext, onPrev, toggleFullscreen]);

  const takeSnapshot = useCallback(() => {
    const video = videoRef.current;
    if (!video || video.videoWidth === 0) {
      flash('No frame available yet.');
      return;
    }

    try {
      const canvas = document.createElement('canvas');
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      const context = canvas.getContext('2d');
      if (!context) return;

      context.drawImage(video, 0, 0, canvas.width, canvas.height);
      canvas.toBlob((blob) => {
        if (!blob) return;

        const link = document.createElement('a');
        link.href = URL.createObjectURL(blob);
        link.download = `${camera.id}-${quality}-${new Date()`
          .toISOString()
          .replace(/[:.]/g, '-')}.png`;
        link.click();
        URL.revokeObjectURL(link.href);
      }, 'image/png');
    } catch {
      flash('Snapshot is blocked by the browser for this stream.');
    }
  }, [camera.id, flash, quality]);

  const copyRtsp = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(stream.rtsp);
      flash('RTSP URL copied to clipboard.');
    } catch {
      flash('Could not copy the RTSP URL.');
    }
  }, [flash, stream.rtsp]);

  const openStreamPage = resolveMediaUrl(stream.webrtc);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-2 backdrop-blur-sm sm:p-6"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={shellRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="player-title"
        className="player-shell animate-fade-up flex h-[95dvh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-emerald-400/20 bg-emerald-400/10 shadow-sm sm:h-[92vh]"
      >
        <header className="flex items-center justify-between gap-4 border-b border-emerald-400/20 bg-emerald-400/10 px-3 py-3 sm:px-5">
          <div className="flex min-w-0 items-center gap-3">
            <div className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-emerald-400/20 bg-emerald-400/10">
              <CameraIcon className="h-4 w-4 text-emerald-400" />
              {phase === 'playing' ? (
                <span
                  className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full border-2 border-emerald-400 bg-emerald-400"
                />
              ) : null}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2
                  id="player-title"
                  className="truncate text-sm font-semibold text-white sm:text-base"
                >
                  {camera.name}
                </h2>
                <span className="hidden rounded border border-zinc-200 bg-zinc-100 px-1.5 py-0.5 font-mono text-[10px] text-zinc-400 lg:inline">
                  {camera.id}
                </span>
              </div>
              <p className="truncate text-[11px] text-zinc-400">
                {camera.group ?? camera.nvrName} · {camera.nvrName}
              </p>
            </div>

            <div className="flex shrink-0 items-center gap-1">
              <span className="mr-2 hidden font-mono text-[11px] tabular-nums text-emerald-400 sm:inline">
                {position.index + 1} / {position.total}
              </span>
              <ControlButton
                label="Previous camera"
                onClick={onPrev}
                disabled={!onPrev}
              >
                <ChevronLeft className="h-4 w-4" />
              </ControlButton>
              <ControlButton
                label="Next camera"
                onClick={onNext}
                disabled={!onNext}
              >
                <ChevronRight className="h-4 w-4" />
              </ControlButton>
              <button
                ref={closeRef}
                type="button"
                onClick={onClose}
                aria-label="Close player"
                className="ml-1 flex h-8 w-8 items-center justify-center rounded-lg border border-emerald-400 text-emerald-300 transition hover:border-emerald-400 hover:bg-emerald-400/10"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="relative min-h-0 flex-1 overflow-hidden bg-zinc-100">
            <video
              ref={videoRef}
              className="h-full w-full object-contain"
              playsInline
              autoPlay
              muted={muted}
            />

            {phase === 'playing' ? (
              <div className="pointer-events-none absolute left-3 top-3 flex flex-wrap items-center gap-1.5">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/20 bg-emerald-400/60 px-2 py-1 text-[10px] font-medium uppercase tracking-wider text-emerald-300 backdrop-blur">
                  <span className="h-1.5 w-1.5 animate-pulse rounded-background-emerald-400" /> Live
                </span>
                {resolution ? (
                  <span className="rounded-full border border-emerald-400/20 bg-emerald-400/60 px-2 py-1 font-mono text-[10px] text-emerald-300 backdrop-blur">
                    {resolution}
                  </span>
                ) : null}
                <span className="rounded-full border border-emerald-400/20 bg-emerald-400/60 px-2 py-1 font-mono text-[10px] uppercase text-emerald-300 backdrop-blur">
                  {codecLabel(codec)} · {quality === 'sub' ? 'Sub' : 'Main'}
                </span>
              </div>
            ) : null}

            {phase === 'connecting' ? (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-emerald-400/60">
                <span className="h-7 w-7 animate-spin text-emerald-400" />
                <p className="text-sm text-emerald-300">Connecting to stream…</p>
                <p className="font-mono text-[10px] uppercase tracking-wider text-emerald-400">
                  {quality} · {codecLabel(codec)} ·{' '}
                  {protocol === 'auto' ? 'Auto' : protocol}
                </p>
              </div>
            ) : null}

            {phase === 'unsupported' ? (
              <div className="absolute inset-0 flex items-center justify-center bg-emerald-900/95 p-5 sm:p-8">
                <div className="max-w-md text-center">
                  <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-emerald-400/20 bg-emerald-900/10">
                    <TriangleAlert className="h-6 w-6 text-emerald-400" />
                  </div>
                  <h3 className="mt-4 text-base font-semibold text-emerald-400">
                    HEVC stream can't be decoded here
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-emerald-300">
                    {errorDetail}
                  </p>
                  <p className="mt-2 text-xs leading-relaxed text-emerald-500">
                    For universal browser playback, configure the NVR to output
                    H.264 on the sub-stream, or add an FFmpeg transcode path in
                    MediaMTX.
                  </p>
                  <div className="mt-5 flex flex-wrap justify-center gap-2">
                    <a
                      href={openStreamPage}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-emerald-400/20 bg-emerald-400/10 px-3 text-[11px] font-medium text-emerald-300 transition:hover:border-emerald-400 hover:bg-emerald-400/10"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      Open stream page
                    </a>
                    <button
                      type="button"
                      onClick={() => setAttempt((value) => value + 1)}
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-emerald-400/20 bg-emerald-400/10 px-3 text-[11px] font-medium text-emerald-300 transition:hover:bg-emerald-400/10"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      Retry
                    </button>
                    <button
                      type="button"
                      onClick={() => void copyRtsp()}
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-emerald-400/20 bg-emerald-400/10 px-3 text-[11px] font-medium text-emerald-300 transition:hover:bg-emerald-400/10"
                    >
                      Copy RTSP
                    </button>
                  </div>
                </div>
              </div>
            ) : null}

            {phase === 'error' ? (
              <div className="absolute inset-0 flex items-center justify-center bg-emerald-900/95 p-5 sm:p-8">
                <div className="max-w-md text-center">
                  <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-emerald-400/20 bg-emerald-900/10">
                    <TriangleAlert className="h-6 w-6 text-emerald-400" />
                  </div>
                  <h3 className="mt-4 text-base font-semibold text-emerald-400">
                    Stream unavailable
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-emerald-300">
                    {errorDetail || 'The stream could not be started.'}
                  </p>
                  <div className="mt-5 flex flex-wrap justify-center gap-2">
                    <button
                      type="button"
                      onClick={() => setAttempt((value) => value + 1)}
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-emerald-400/20 bg-emerald-400/10 px-3 text-[11px] font-medium text-emerald-300 transition:hover:bg-emerald-400/10"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      Retry
                    </button>
                    <button
                      type="button"
                      onClick={() => setProtocol('hls')}
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-emerald-400/20 bg-emerald-400/10 px-3 text-[11px] font-medium text-emerald-300 transition:hover:bg-emerald-400/10"
                    >
                      Try HLS
                    </button>
                    <a
                      href={openStreamPage}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-emerald-400/20 bg-emerald-400/10 px-3 text-[11px] font-medium text-emerald-300 transition:hover:border-emerald-400 hover:bg-emerald-400/10"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      Open stream page
                    </a>
                  </div>
                </div>
              </div>
            ) : null}

            {notice ? (
              <div className="absolute bottom-3 left-1/2 -translate-x-1/2 rounded-lg border border-emerald-400/20 bg-emerald-400/10 px-3 py-2 text-xs text-emerald-200 shadow-sm backdrop-blur">
                {notice}
              </div>
            ) : null}
          </div>

          <div className="border-t border-emerald-400/20 px-3 py-2.5 sm:px-4">
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center rounded-lg border border-emerald-400/20 bg-emerald-400/10 p-0.5">
                {['sub', 'main'] as const.map((value) => (
                  <button
                    key={value}
                    type="button"
                    onClick={() => setQuality(value)}
                    className={cn(
                      'rounded-md px-2.5 py-1 text-[11px] font-medium transition',
                      quality === value
                        ? 'bg-emerald-400/10 text-emerald-300'
                      : 'text-emerald-300 hover:text-emerald-400 hover:bg-emerald-400/10',
                    )}
                  >
                    {value === 'sub' ? 'Sub' : 'Main'}
                  </button>
                ))}
              </div>

              <div className="hidden items-center gap-1.5 rounded-lg border border-emerald-400/20 bg-emerald-400/10 px-2 py-1.5 text-[11px] text-emerald-300 sm:flex">
                <span className="font-mono">{codecLabel(codec)}</span>
                {!camera.browserPlayable[quality] ? (
                  <span className="text-emerald-400/80">· no native support</span>
                ) : (
                  <span className="text-emerald-400/80">· browser ready</span>
                )}
              </div>

              <select
                value={protocol}
                onChange={(event) => {
                  setProtocol(event.target.value as Protocol);
                }}
                aria-label="Playback protocol"
                className="h-8 rounded-lg border border-emerald-400/20 bg-emerald-400/10 px-2 text-[11px] text-emerald-300 outline-none transition focus:border-emerald-400"
              >
                <option value="auto">Auto</option>
                <option value="webrtc">WebRTC</option>
                <option value="hls">HLS</option>
              </select>

              <div className="ml-auto flex items-center gap-1">
                <ControlButton
                  label={muted ? 'Unmute' : 'Mute'}
                  onClick={() => setMuted((value) => !value)}
                >
                  {muted ? (
                    <VolumeX className="h-4 w-4" />
                  ) : (
                    <Volume2 className="h-4 w-4" />
                  )}
                </ControlButton>
                <ControlButton label="Snapshot" onClick={takeSnapshot}>
                  <CameraIcon className="h-4 w-4" />
                </ControlButton>
                <ControlButton label="PTZ (not implemented)" disabled>
                  <Move className="h-4 w-4" />
                </ControlButton>
                <ControlButton
                  label="Stream info"
                  active={showInfo}
                  onClick={() => setShowInfo((value) => !value)}
                >
                  <Info className="h-4 w-4" />
                </ControlButton>
                <ControlButton
                  label={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
                  onClick={() => void toggleFullscreen()}
                >
                  {isFullscreen ? (
                    <Minimize2 className="h-4 w-4" />
                  ) : (
                    <Maximize2 className="h-4 w-4" />
                  )}
                </ControlButton>
              </div>
            </div>

            {showInfo ? (
              <div className="mt-3 grid gap-3 rounded-lg border border-emerald-400/20 bg-emerald-400/10/70 p-3 sm:grid-cols-2">
                <InfoRow
                  label="Path"
                  value={quality === 'sub' ? camera.id : `${camera.id}_main`}
                />
                <InfoRow label="Tracks" value={camera.status.tracks?.join(', ') || '—'} />
                <InfoRow label="RTSP" value={stream.rtsp} />
                <InfoRow label="HLS" value={stream.hls} />
                <InfoRow label="WHEP" value={stream.whep} />
                <InfoRow
                  label="Notes"
                  value={camera.notes ?? 'No notes for this camera.'}
                />
              </div>
            ) : null}

            <p className="mt-2 hidden text-[10px] text-zinc-500 sm:block">
              ← → switch camera · M mute · F fullscreen · Esc close
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}