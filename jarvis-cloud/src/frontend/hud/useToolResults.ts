import {
  useEffect,
  useRef,
  useState,
  useCallback,
  useMemo,
  type Dispatch,
  type SetStateAction,
} from "react";
import type { ToolResult } from "./types";
import { hudDebugLog, hudDebugWarn, isHudDebugEnabled } from "./debugHud";
import {
  resolveToolStreamHttpOrigin,
  toolStreamHostMismatchHint,
  toolStreamWebSocketUrl,
} from "./toolStreamUrl";

export type ToolStreamStatus = "connecting" | "open" | "closed";

const MAX_LOG_LINES = 24;

function pushDiagLine(setLines: Dispatch<SetStateAction<string[]>>, message: string): void {
  if (!isHudDebugEnabled()) return;
  const ts = new Date().toISOString().slice(11, 23);
  const line = `${ts} ${message}`;
  console.log("[JARVIS-HUD]", line);
  setLines((prev) => [...prev.slice(-(MAX_LOG_LINES - 1)), line]);
}

export interface HudStreamDiagnostics {
  wsUrl: string;
  toolStreamHttpOrigin: string;
  hostMismatchHint: string | null;
  streamStatus: ToolStreamStatus;
  resultsCount: number;
  panelsCount: number;
  lastClose: { code: number; reason: string } | null;
  lastError: string | null;
  lastMessageSummary: string | null;
  logLines: string[];
}

export function useToolResults(panelsCount: number) {
  const [results, setResults] = useState<ToolResult[]>([]);
  const [flashKey, setFlashKey] = useState(0);
  const [streamStatus, setStreamStatus] = useState<ToolStreamStatus>("connecting");
  const [logLines, setLogLines] = useState<string[]>([]);
  const [lastClose, setLastClose] = useState<{ code: number; reason: string } | null>(null);
  const [lastError, setLastError] = useState<string | null>(null);
  const [lastMessageSummary, setLastMessageSummary] = useState<string | null>(null);
  const [wsUrlState, setWsUrlState] = useState(() => toolStreamWebSocketUrl());

  const reconnectAttempt = useRef(0);

  const clearResults = useCallback(() => {
    setResults([]);
    setFlashKey(0);
    pushDiagLine(setLogLines, "clearResults()");
  }, []);

  useEffect(() => {
    let ws: WebSocket | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | undefined;
    let cancelled = false;

    function connect() {
      if (cancelled) return;
      const url = toolStreamWebSocketUrl();
      setWsUrlState(url);
      setStreamStatus("connecting");
      pushDiagLine(setLogLines, `connect() → ${url}`);
      hudDebugLog("WebSocket connecting", {
        url,
        toolStreamOrigin: resolveToolStreamHttpOrigin(),
        mismatchHint: toolStreamHostMismatchHint(),
      });

      ws = new WebSocket(url);

      ws.onopen = () => {
        reconnectAttempt.current = 0;
        if (isHudDebugEnabled()) setLastError(null);
        setStreamStatus("open");
        pushDiagLine(setLogLines, "onopen: WebSocket OPEN");
        hudDebugLog("WebSocket open", { readyState: ws?.readyState });
      };

      ws.onmessage = (event) => {
        const raw =
          typeof event.data === "string"
            ? event.data
            : `[non-string length=${String((event.data as Blob)?.size ?? "?")}]`;
        const preview =
          raw.length > 280 ? `${raw.slice(0, 280)}… (${raw.length} chars)` : raw;
        if (isHudDebugEnabled()) setLastMessageSummary(preview);

        try {
          const parsed = JSON.parse(raw) as unknown;
          hudDebugLog("onmessage raw", preview);

          if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
            const msg = `ignored: root is ${parsed === null ? "null" : Array.isArray(parsed) ? "array" : typeof parsed}`;
            pushDiagLine(setLogLines, msg);
            hudDebugWarn(msg, parsed);
            return;
          }

          const data = parsed as Record<string, unknown>;
          const tool = data.tool;
          const payload = data.data;

          if (tool == null || tool === "") {
            const msg = `ignored: missing tool (keys=${Object.keys(data).join(",")})`;
            pushDiagLine(setLogLines, msg);
            hudDebugWarn(msg, data);
            return;
          }

          if (payload == null) {
            const msg = `ignored: data is null/undefined (tool=${String(tool)})`;
            pushDiagLine(setLogLines, msg);
            hudDebugWarn(msg, data);
            return;
          }

          if (typeof payload !== "object") {
            const msg = `ignored: data is ${typeof payload}, need object (tool=${String(tool)})`;
            pushDiagLine(setLogLines, msg);
            hudDebugWarn(msg, { payload });
            return;
          }

          const timestamp =
            typeof data.timestamp === "number" ? data.timestamp : Date.now();
          const result: ToolResult = {
            tool: String(tool),
            data: payload as Record<string, unknown>,
            timestamp,
          };

          pushDiagLine(setLogLines, `accepted tool=${result.tool} keys=${Object.keys(result.data).join(",")}`);
          setResults((prev) => [...prev, result]);
          setFlashKey((k) => k + 1);
        } catch (e) {
          const errText = e instanceof Error ? e.message : String(e);
          if (isHudDebugEnabled()) setLastError(errText);
          pushDiagLine(setLogLines, `JSON.parse error: ${errText}`);
          hudDebugWarn("parse error", e, { preview });
        }
      };

      ws.onclose = (ev) => {
        if (cancelled) return;
        const info = { code: ev.code, reason: ev.reason || "" };
        if (isHudDebugEnabled()) setLastClose(info);
        setStreamStatus("closed");
        ws = null;
        pushDiagLine(
          setLogLines,
          `onclose code=${ev.code} reason=${ev.reason || "(none)"} clean=${ev.wasClean}`
        );
        hudDebugWarn("WebSocket closed", info);

        const delay = Math.min(3000, 500 + reconnectAttempt.current * 400);
        reconnectAttempt.current += 1;
        pushDiagLine(setLogLines, `reconnect in ${delay}ms (attempt ${reconnectAttempt.current})`);
        reconnectTimer = setTimeout(connect, delay);
      };

      ws.onerror = () => {
        if (isHudDebugEnabled()) {
          setLastError("WebSocket error (see console / onclose code)");
        }
        pushDiagLine(setLogLines, "onerror fired (browser hides details; check onclose)");
        hudDebugWarn("WebSocket error event");
        ws?.close();
      };
    }

    connect();

    return () => {
      cancelled = true;
      clearTimeout(reconnectTimer);
      pushDiagLine(setLogLines, "hook cleanup: closing WebSocket");
      ws?.close();
      ws = null;
    };
  }, []);

  const hudStreamDiagnostics: HudStreamDiagnostics = useMemo(
    () => ({
      wsUrl: wsUrlState,
      toolStreamHttpOrigin: resolveToolStreamHttpOrigin(),
      hostMismatchHint: toolStreamHostMismatchHint(),
      streamStatus,
      resultsCount: results.length,
      panelsCount,
      lastClose,
      lastError,
      lastMessageSummary,
      logLines,
    }),
    [
      wsUrlState,
      streamStatus,
      results.length,
      panelsCount,
      lastClose,
      lastError,
      lastMessageSummary,
      logLines,
    ]
  );

  return { results, clearResults, flashKey, streamStatus, hudStreamDiagnostics };
}
