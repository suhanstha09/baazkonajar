import 'dotenv/config';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import YAML from 'yaml';
import { z } from 'zod';
import type { AppConfig, Codec, NvrConfig, ResolvedCamera } from './types.js';

const codecSchema = z.enum(['h264', 'hevc', 'unknown']);
const transportSchema = z.enum(['tcp', 'udp']);

const nvrSchema = z.object({
  name: z.string().min(1),
  host: z.string().min(1),
  port: z.number().int().positive().default(554),
  usernameEnv: z.string().min(1),
  passwordEnv: z.string().min(1),
  transport: transportSchema.default('tcp'),
});

const cameraSchema = z.object({
  id: z
    .string()
    .regex(
      /^[a-z0-9_]+$/,
      'camera id must contain only lowercase letters, numbers, and underscores',
    ),
  name: z.string().min(1),
  nvr: z.string().min(1),
  group: z.string().optional(),
  mainPath: z.string().min(1),
  subPath: z.string().min(1).optional(),
  codecs: z
    .object({
      main: codecSchema.optional(),
      sub: codecSchema.optional(),
    })
    .optional(),
  ptz: z.boolean().optional(),
  notes: z.string().optional(),
});

const appSchema = z.object({
  nvrs: z.record(z.string(), nvrSchema),
  cameras: z.array(cameraSchema).min(1),
});

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

function buildRtspUrl(nvr: NvrConfig, path: string): string {
  const username = encodeURIComponent(requireEnv(nvr.usernameEnv));
  const password = encodeURIComponent(requireEnv(nvr.passwordEnv));
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return `rtsp://${username}:${password}@${nvr.host}:${nvr.port}${normalizedPath}`;
}

export function loadConfig(file = process.env.CONFIG_FILE ?? 'config/cameras.yaml'): AppConfig {
  const configPath = resolve(file);
  const raw = YAML.parse(readFileSync(configPath, 'utf8'));
  const parsed = appSchema.parse(raw) as AppConfig;

  const ids = new Set<string>();
  for (const camera of parsed.cameras) {
    if (ids.has(camera.id)) {
      throw new Error(`Duplicate camera id: ${camera.id}`);
    }
    ids.add(camera.id);

    if (!parsed.nvrs[camera.nvr]) {
      throw new Error(`Camera ${camera.id} references unknown NVR: ${camera.nvr}`);
    }
  }

  return parsed;
}

export function resolveCameras(config: AppConfig): ResolvedCamera[] {
  return config.cameras.map((camera) => {
    const nvrConfig = config.nvrs[camera.nvr];
    const subPath = camera.subPath ?? camera.mainPath;

    return {
      ...camera,
      nvrConfig,
      paths: {
        sub: camera.id,
        main: `${camera.id}_main`,
      },
      rtsp: {
        sub: buildRtspUrl(nvrConfig, subPath),
        main: buildRtspUrl(nvrConfig, camera.mainPath),
      },
      codecs: {
        main: (camera.codecs?.main ?? 'unknown') as Codec,
        sub: (camera.codecs?.sub ?? 'unknown') as Codec,
      },
    };
  });
}
