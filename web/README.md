# Baaj Konajar — Web UI

Next.js frontend for the VMS control plane. It talks to the Node adapter through
a server-side proxy, then plays camera streams directly from MediaMTX.

## Run locally

The adapter stack must be running first:

```powershell
cd E:\VMS\Frigate\adapter
docker compose up -d
```

Then start the UI:

```powershell
cd E:\VMS\Frigate\web
npm install
npm run dev
```

Open <http://localhost:3001>.

`ADAPTER_URL` defaults to `http://127.0.0.1:3000` in `.env.local`. The browser
never talks to the adapter directly; `/backend/*` is proxied by Next.js so the
adapter does not need to expose CORS to every client.

## What it does

- Camera grid with search, NVR/group filters, PTZ filter, and 2/3/4-column
  density.
- Live player modal with sub/main stream switching.
- WebRTC (WHEP) playback for H.264 streams.
- HLS playback for streams the browser can decode (H.264, and HEVC where
  supported).
- Client-side PNG snapshot from the current video frame.
- Health, NVR inventory, and MediaMTX path table in the System tab.
- Auto-refresh every 15 seconds and on window focus.

## Stream behavior

| Codec | Playback path | Notes |
| --- | --- | --- |
| H.264 | WebRTC / WHEP | Best latency; works in Chrome, Edge, Firefox, Safari. |
| HEVC / H.265 | HLS | Safari supports HEVC natively. Chrome/Edge need OS-level HEVC support. |

The Tiandy NVR currently exposes HEVC on both sub and main streams. In Chrome
those cameras show an HEVC unsupported panel. To make every camera browser
playable, either:

1. Configure the Tiandy NVR to output H.264 on the sub-stream, or
2. Add an FFmpeg transcode path in MediaMTX (HEVC → H.264).

Hikvision sub-streams are already H.264 and play over WebRTC.

MediaMTX advertises `PUBLIC_HOST` from the adapter. The UI rewrites
`localhost`/`127.0.0.1` in stream URLs to the hostname used to open the UI, so
opening `http://<lan-ip>:3001` also works for WebRTC playback.

## Production build

```powershell
npm run build
npm start
```

Or run the whole stack in Docker:

```powershell
cd E:\VMS\Frigate\adapter
docker compose up -d --build
```

This adds the `vms-web` service on port 3001, with `ADAPTER_URL=http://adapter:3000`.

## Environment

| Variable | Default | Purpose |
| --- | --- | --- |
| `ADAPTER_URL` | `http://127.0.0.1:3000` | Server-side adapter URL. |
| `ADAPTER_API_KEY` | unset | Sent as `X-API-Key` when the adapter requires auth. |

## Notes

- The adapter API key is never exposed to the browser; only the Next.js proxy
  reads it.
- PTZ controls are disabled until the adapter implements ONVIF/ISAPI.
- HLS sessions in MediaMTX v1.22 use cookies. Safari's native HLS path works on
  localhost; for LAN access over plain HTTP, use WebRTC where possible or put
  MediaMTX behind HTTPS.
