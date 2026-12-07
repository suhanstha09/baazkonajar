import Fastify from 'fastify';
import cors from '@fastify/cors';
import { registerApiKeyAuth } from './auth.js';
import { toCameraDto } from './cameras.js';
import { loadConfig, resolveCameras } from './config.js';
import { MediaMtxClient } from './mediamtx.js';
import { buildStreamUrls, getPublicMediaConfig } from './streams.js';
import type {
  MediaMtxPathConfig,
  MediaMtxPathInfo,
  Transport,
} from './types.js';

const API_KEY = process.env.ADAPTER_API_KEY;
const MEDIAMTX_API_URL = process.env.MEDIAMTX_API_URL ?? 'http://127.0.0.1:9997';
const MEDIAMTX_API_USER = process.env.MEDIAMTX_API_USER;
const MEDIAMTX_API_PASS = process.env.MEDIAMTX_API_PASS;
const SYNC_INTERVAL_MS = Number(process.env.SYNC_INTERVAL_MS ?? 30_000);
const REFRESH_INTERVAL_MS = Number(process.env.REFRESH_INTERVAL_MS ?? 10_000);

function redactCredentials(source: string | undefined): string | undefined {
  if (!source) {
    return source;
  }

  return source.replace(/^(rtsps?:\/\/)[^@/]+@/i, '$1<redacted>@');
}

function desiredPathConfig(
  source: string,
  transport: Transport,
): MediaMtxPathConfig {
  return {
    source,
    sourceOnDemand: true,
    rtspTransport: transport,
    sourceOnDemandStartTimeout: '10s',
    sourceOnDemandCloseAfter: '30s',
  };
}

async function ensurePath(
  client: MediaMtxClient,
  existing: Map<string, MediaMtxPathInfo>,
  name: string,
  source: string,
  transport: Transport,
): Promise<void> {
  const desired = desiredPathConfig(source, transport);
  const current = existing.get(name);

  if (!current) {
    await client.addPath(name, desired);
    existing.set(name, { name, ...desired });
    return;
  }

  if (
    redactCredentials(current.source) !== redactCredentials(desired.source) ||
    current.rtspTransport !== desired.rtspTransport ||
    current.sourceOnDemand !== desired.sourceOnDemand
  ) {
    await client.editPath(name, desired);
    existing.set(name, { name, ...desired });
  }
}

export async function buildServer() {
  const config = loadConfig();
  const cameras = resolveCameras(config);
  const media = getPublicMediaConfig();
  const mediamtx = new MediaMtxClient(
    MEDIAMTX_API_URL,
    MEDIAMTX_API_USER,
    MEDIAMTX_API_PASS,
  );

  const app = Fastify({ logger: true });
  await app.register(cors, { origin: true });
  registerApiKeyAuth(app, API_KEY);

  let runtimePaths: Map<string, MediaMtxPathInfo> | null = null;
  let lastSync: string | null = null;
  let lastSyncError: string | null = null;

  async function refreshRuntime(): Promise<void> {
    try {
      const items = await mediamtx.listRuntimePaths();
      runtimePaths = new Map(items.map((item) => [item.name, item]));
    } catch {
      runtimePaths = null;
    }
  }

  async function syncPaths(): Promise<void> {
    try {
      const configPaths = await mediamtx.listConfigPaths();
      const existing = new Map(configPaths.map((item) => [item.name, item]));

      for (const camera of cameras) {
        await ensurePath(
          mediamtx,
          existing,
          camera.paths.sub,
          camera.rtsp.sub,
          camera.nvrConfig.transport,
        );
        await ensurePath(
          mediamtx,
          existing,
          camera.paths.main,
          camera.rtsp.main,
          camera.nvrConfig.transport,
        );
      }

      lastSync = new Date().toISOString();
      lastSyncError = null;
    } catch (error) {
      lastSyncError = error instanceof Error ? error.message : String(error);
      app.log.warn({ err: error }, 'MediaMTX path sync failed');
    }
  }

  await refreshRuntime();
  await syncPaths();

  setInterval(() => {
    void refreshRuntime();
  }, REFRESH_INTERVAL_MS).unref();

  setInterval(() => {
    void syncPaths();
  }, SYNC_INTERVAL_MS).unref();

  app.get('/', async () => ({
    name: 'vms-adapter',
    version: '0.1.0',
    cameras: cameras.length,
    endpoints: [
      '/health',
      '/api/cameras',
      '/api/cameras/:id',
      '/api/cameras/:id/streams',
      '/api/nvrs',
      '/api/mediamtx/paths',
      '/api/sync',
    ],
  }));

  app.get('/health', async () => {
    const online = runtimePaths
      ? cameras.filter(
          (camera) => runtimePaths?.get(camera.paths.sub)?.ready,
        ).length
      : null;

    return {
      status: lastSyncError ? 'degraded' : 'ok',
      uptimeSeconds: Math.round(process.uptime()),
      cameras: {
        total: cameras.length,
        online,
      },
      mediamtx: {
        api: MEDIAMTX_API_URL,
        reachable: runtimePaths !== null,
        lastSync,
        lastSyncError,
      },
    };
  });

  app.get('/api/cameras', async () => {
    await refreshRuntime();
    return {
      count: cameras.length,
      cameras: cameras.map((camera) =>
        toCameraDto(camera, runtimePaths, media),
      ),
    };
  });

  app.get<{ Params: { id: string } }>(
    '/api/cameras/:id',
    async (request, reply) => {
      const camera = cameras.find((item) => item.id === request.params.id);
      if (!camera) {
        return reply.code(404).send({ error: 'Camera not found' });
      }

      await refreshRuntime();
      return toCameraDto(camera, runtimePaths, media);
    },
  );

  app.get<{ Params: { id: string } }>(
    '/api/cameras/:id/streams',
    async (request, reply) => {
      const camera = cameras.find((item) => item.id === request.params.id);
      if (!camera) {
        return reply.code(404).send({ error: 'Camera not found' });
      }

      return {
        id: camera.id,
        codecs: camera.codecs,
        browserPlayable: {
          main: camera.codecs.main === 'h264',
          sub: camera.codecs.sub === 'h264',
        },
        streams: {
          sub: buildStreamUrls(media, camera.paths.sub),
          main: buildStreamUrls(media, camera.paths.main),
        },
      };
    },
  );

  app.get('/api/nvrs', async () =>
    Object.entries(config.nvrs).map(([id, nvr]) => ({
      id,
      name: nvr.name,
      host: nvr.host,
      port: nvr.port,
      transport: nvr.transport,
      cameras: cameras.filter((camera) => camera.nvr === id).length,
    })),
  );

  app.post('/api/sync', async () => {
    await syncPaths();
    return {
      ok: lastSyncError === null,
      lastSync,
      lastSyncError,
    };
  });

  app.get('/api/mediamtx/paths', async () => mediamtx.listRuntimePaths());

  app.post<{ Params: { id: string } }>(
    '/api/cameras/:id/ptz',
    async (_request, reply) =>
      reply.code(501).send({
        error: 'PTZ not implemented yet',
        hint: 'Add ONVIF/ISAPI support in the adapter before exposing this endpoint.',
      }),
  );

  app.get<{ Params: { id: string } }>(
    '/api/cameras/:id/snapshot',
    async (_request, reply) =>
      reply.code(501).send({
        error: 'Snapshot not implemented yet',
        hint: 'Add FFmpeg frame capture or NVR snapshot API support.',
      }),
  );

  return app;
}
