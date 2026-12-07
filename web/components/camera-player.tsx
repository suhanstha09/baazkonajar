'use client';

import { useState } from 'react';
import { Video as VideoIcon, Cctv, ChevronLeft, ChevronRight, ExternalLink, Info, Loader2, Maximize2, Minimize2, Move, RefreshCw, TriangleAlert, Volume2, VolumeX, X } from 'lucide-react';
import type { Camera } from '@/lib/types';
import { cn } from '@/lib/cn';

export function CameraPlayer({
  camera,
  onClose,
}: {
  camera: Camera;
  onClose: () => void;
}) {
  const [quality, setQuality] = useState<'sub' | 'main'>('sub');
  const [protocol, setProtocol] = useState<'auto' | 'webrtc' | 'hls'>('auto');
  const [playing, setPlaying] = useState(false);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-2 backdrop-blur-sm sm:p-6">
      <div className="player-shell animate-fade-up flex h-[95dvh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-zinc-300 bg-zinc-100 shadow-sm sm:h-[92vh]">
        <header className="flex items-center justify-between gap-4 border-b border-zinc-300 px-3 py-3 sm:px-5">
          <div className="flex min-w-0 items-center gap-3">
            <div className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-zinc-300 bg-zinc-100">
              <Cctv className="h-4 w-4 text-zinc-500" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="truncate text-sm font-semibold text-zinc-900 sm:text-base">
                  {camera.name}
                </h2>
              </div>
            </div>
          </div>

          <div className="relative min-h-0 flex-1 overflow-hidden bg-zinc-100">
            <video
              playsInline
              autoPlay
              muted
              className="h-full w-full object-contain"
            />
          </div>

          <div className="border-t border-zinc-300 px-3 py-2.5 sm:px-4">
            <div className="flex flex-col items-start gap-2">
              <span className="text-[10px] uppercase tracking-wider text-zinc-600">Status</span>
              <p className="text-zinc-400">{playing ? 'Live' : 'Idle'}</p>
            </div>
          </div>
        </header>
      </div>
    </div>
  );
}