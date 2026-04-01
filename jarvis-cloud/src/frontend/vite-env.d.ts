/// <reference types="vite/client" />

interface ImportMetaEnv {
  /**
   * HTTPS origin of the Worker that receives ElevenLabs webhooks (same as WORKER_URL in setup-agent).
   * Required in Vite dev when webhooks hit production/deployed Worker; otherwise HUD WebSocket stays on localhost and never sees events.
   */
  readonly VITE_TOOL_STREAM_ORIGIN?: string;
  /** e.g. http://127.0.0.1:8787 — local wrangler for API proxy + default WebSocket when VITE_TOOL_STREAM_ORIGIN is unset */
  readonly VITE_DEV_WORKER_ORIGIN?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
