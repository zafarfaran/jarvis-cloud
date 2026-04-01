/**
 * Tool webhooks (ElevenLabs) and the HUD WebSocket must hit the **same** Worker origin
 * so they share one Durable Object (session_id). Local Vite + deployed webhooks = no events
 * unless you point the WebSocket at that deployed origin via VITE_TOOL_STREAM_ORIGIN.
 */

function normalizeToOrigin(raw: string): string {
  const s = raw.trim();
  const withScheme = s.startsWith("http://") || s.startsWith("https://") ? s : `https://${s}`;
  return new URL(withScheme).origin;
}

/** HTTP(S) origin where /api/tool/* and /api/tool-stream live. */
export function resolveToolStreamHttpOrigin(): string {
  const explicit = (import.meta.env.VITE_TOOL_STREAM_ORIGIN as string | undefined)?.trim();
  if (explicit) {
    return normalizeToOrigin(explicit);
  }

  if (import.meta.env.DEV) {
    const dev =
      (import.meta.env.VITE_DEV_WORKER_ORIGIN as string | undefined)?.trim() ??
      "http://127.0.0.1:8787";
    const withScheme =
      dev.startsWith("http://") || dev.startsWith("https://") ? dev : `http://${dev}`;
    return new URL(withScheme).origin;
  }

  return window.location.origin;
}

export function toolStreamWebSocketUrl(): string {
  const origin = resolveToolStreamHttpOrigin();
  const u = new URL(origin);
  u.protocol = u.protocol === "https:" ? "wss:" : "ws:";
  u.pathname = "/api/tool-stream";
  u.searchParams.set("session_id", "default");
  return u.toString();
}

/**
 * In dev, if we're still on localhost and user did not set VITE_TOOL_STREAM_ORIGIN,
 * webhooks almost certainly go to a deployed Worker — explain the mismatch.
 */
export function toolStreamHostMismatchHint(): string | null {
  if (!import.meta.env.DEV) return null;
  if ((import.meta.env.VITE_TOOL_STREAM_ORIGIN as string | undefined)?.trim()) {
    return null;
  }
  const o = resolveToolStreamHttpOrigin();
  if (!/127\.0\.0\.1|localhost/i.test(o)) return null;
  return (
    "ElevenLabs calls your deployed Worker; this HUD was opening a WebSocket to local wrangler only — two different Durable Objects, so broadcasts never reach the browser. " +
    "Set VITE_TOOL_STREAM_ORIGIN=https://YOUR-WORKER-HOST in .env.development (same origin as WORKER_URL in setup-agent, no path), restart Vite, reload."
  );
}
