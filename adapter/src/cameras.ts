import {
  buildStreamUrls,
  getPublicMediaConfig,
  isBrowserPlayable,
  type PublicMediaConfig,
  type PublicStreamUrls,
} from './streams.js';
import type { MediaMtxPathInfo, ResolvedCamera } from './types.js';

export interface CameraDto {
  id: string;
  name: string;
  group?: string;
  nvr: string;
  nvrName: string;
  ptz: boolean;
  notes?: string;
  codecs: {
    main: string;
    sub: string;
  };
  browserPlayable: {
    main: boolean;
    sub: boolean;
  };
  streams: {
    sub: PublicStreamUrls;
    main: PublicStreamUrls;
  };
  status: {
    online: boolean | null;
    readers: number | null;
    tracks: string[] | null;
  };
}

export function toCameraDto(
  camera: ResolvedCamera,
  runtimePaths: Map<string, MediaMtxPathInfo> | null,
  media: PublicMediaConfig = getPublicMediaConfig(),
): CameraDto {
  const runtime = runtimePaths?.get(camera.paths.sub) ?? null;

  return {
    id: camera.id,
    name: camera.name,
    group: camera.group,
    nvr: camera.nvr,
    nvrName: camera.nvrConfig.name,
    ptz: camera.ptz ?? false,
    notes: camera.notes,
    codecs: {
      main: camera.codecs.main,
      sub: camera.codecs.sub,
    },
    browserPlayable: {
      main: isBrowserPlayable(camera.codecs.main),
      sub: isBrowserPlayable(camera.codecs.sub),
    },
    streams: {
      sub: buildStreamUrls(media, camera.paths.sub),
      main: buildStreamUrls(media, camera.paths.main),
    },
    status: {
      online: runtimePaths ? Boolean(runtime?.ready) : null,
      readers: runtime?.readers ?? null,
      tracks: runtime?.tracks ?? null,
    },
  };
}
