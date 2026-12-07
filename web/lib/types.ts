export type Codec = 'h264' | 'hevc' | 'unknown';

export interface StreamUrls {
  webrtc: string;
  whep: string;
  hls: string;
  rtsp: string;
}

export interface CameraStatus {
  online: boolean | null;
  readers: number | null;
  tracks: string[] | null;
}

export interface Camera {
  id: string;
  name: string;
  group?: string;
  nvr: string;
  nvrName: string;
  ptz: boolean;
  notes?: string;
  codecs: {
    main: Codec;
    sub: Codec;
  };
  browserPlayable: {
    main: boolean;
    sub: boolean;
  };
  streams: {
    sub: StreamUrls;
    main: StreamUrls;
  };
  status: CameraStatus;
}

export interface CamerasResponse {
  count: number;
  cameras: Camera[];
}

export interface HealthResponse {
  status: 'ok' | 'degraded' | string;
  uptimeSeconds: number;
  cameras: {
    total: number;
    online: number | null;
  };
  mediamtx: {
    api: string;
    reachable: boolean;
    lastSync: string | null;
    lastSyncError: string | null;
  };
}

export interface Nvr {
  id: string;
  name: string;
  host: string;
  port: number;
  transport: 'tcp' | 'udp';
  cameras: number;
}

export interface MediaMtxReader {
  type: string;
  id: string;
}

export interface MediaMtxPath {
  name: string;
  ready?: boolean;
  readers?: MediaMtxReader[];
  tracks?: string[];
  bytesReceived?: number;
  source?: string;
}

export interface SyncResponse {
  ok: boolean;
  lastSync: string | null;
  lastSyncError: string | null;
}
