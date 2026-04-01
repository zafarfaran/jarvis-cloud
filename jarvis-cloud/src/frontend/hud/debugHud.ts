/** Dev / manual diagnostics for tool WebSocket + HUD pipeline. */
export function isHudDebugEnabled(): boolean {
  if (import.meta.env.DEV) return true;
  if (typeof window === "undefined") return false;
  try {
    if (new URLSearchParams(window.location.search).get("debug") === "1") return true;
    if (window.localStorage?.getItem("JARVIS_DEBUG") === "1") return true;
  } catch {
    /* ignore */
  }
  return false;
}

export function hudDebugLog(...args: unknown[]): void {
  if (isHudDebugEnabled()) {
    console.log("[JARVIS-HUD]", ...args);
  }
}

export function hudDebugWarn(...args: unknown[]): void {
  if (isHudDebugEnabled()) {
    console.warn("[JARVIS-HUD]", ...args);
  }
}
