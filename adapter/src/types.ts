export type Codec = 'h264' | 'hevc' | 'unknown';
export type Transport = 'tcp' | 'udp';

export interface NvrConfig {
  name: string;
  host: string;
  port: number;
  usernameEnv: string;
  passwordEnv: string;
  transport: Transport;
}

export interface CameraConfig {
  id: string;
  name: string;
  nvr: string;
  group?: string;
  mainPath: string;
  subPath?: string;
  codecs?: {
    main?: Codec;
    sub?: Codec;
  };
  ptz?: boolean;
  notes?: string;
}

export interface AppConfig {
  nvrs: Record<string, NvrConfig>;
  cameras: CameraConfig[];
}

export interface ResolvedCamera extends CameraConfig {
  nvrConfig: NvrConfig;
  paths: {
    sub: string;
    main: string;
  };
  rtsp: {
    sub: string;
    main: string;
  };
  codecs: {
    main: Codec;
    sub: Codec;
  };
}

export interface MediaMtxPathConfig {
  source: string;
  sourceOnDemand: boolean;
  rtspTransport: Transport;
  sourceOnDemandStartTimeout: string;
  sourceOnDemandCloseAfter: string;
}

export interface MediaMtxPathInfo {
  name: string;
  source?: string;
  sourceOnDemand?: boolean;
  rtspTransport?: string;
  ready?: boolean;
  readers?: number;
  tracks?: string[];
  readyTime?: string;
}

export interface MediaMtxListResponse<T> {
  itemCount: number;
  pageCount: number;
  items: T[];
}
