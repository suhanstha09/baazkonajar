import type {
  MediaMtxListResponse,
  MediaMtxPathConfig,
  MediaMtxPathInfo,
} from './types.js';

export class MediaMtxClient {
  private readonly authHeader?: string;

  constructor(
    private readonly baseUrl: string,
    username?: string,
    password?: string,
  ) {
    if (username && password) {
      this.authHeader = `Basic ${Buffer.from(`${username}:${password}`).toString('base64')}`;
    }
  }

  private url(path: string): string {
    return `${this.baseUrl.replace(/\/$/, '')}${path}`;
  }

  private async request<T>(path: string, init?: RequestInit): Promise<T> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);
    const headers = new Headers(init?.headers);

    if (this.authHeader) {
      headers.set('authorization', this.authHeader);
    }

    try {
      const response = await fetch(this.url(path), {
        ...init,
        headers,
        signal: controller.signal,
      });
      const text = await response.text();

      if (!response.ok) {
        throw new Error(
          `MediaMTX ${init?.method ?? 'GET'} ${path} failed: ${response.status} ${text}`,
        );
      }

      if (!text) {
        return undefined as T;
      }

      return JSON.parse(text) as T;
    } finally {
      clearTimeout(timeout);
    }
  }

  async listRuntimePaths(): Promise<MediaMtxPathInfo[]> {
    const data = await this.request<MediaMtxListResponse<MediaMtxPathInfo>>(
      '/v3/paths/list',
    );
    return data.items;
  }

  async listConfigPaths(): Promise<MediaMtxPathInfo[]> {
    const data = await this.request<MediaMtxListResponse<MediaMtxPathInfo>>(
      '/v3/config/paths/list',
    );
    return data.items;
  }

  async addPath(name: string, config: MediaMtxPathConfig): Promise<void> {
    await this.request(`/v3/config/paths/add/${encodeURIComponent(name)}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(config),
    });
  }

  async editPath(name: string, config: MediaMtxPathConfig): Promise<void> {
    await this.request(`/v3/config/paths/patch/${encodeURIComponent(name)}`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(config),
    });
  }
}
