import type { ToolResult } from "./types";
import { TOOL_META, toolMetaFor } from "./toolMeta";
import type { ToolStreamStatus } from "./useToolResults";

function formatTime(ts: number): string {
  const d = new Date(ts);
  return d.toLocaleTimeString(undefined, {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });
}

function outcomeLabel(data: Record<string, unknown>): string {
  if (typeof data.error === "string") return "FAIL";
  if (data.success === false) return "FAIL";
  if (data.success === true) return "OK";
  if (typeof data.count === "number") return `${data.count} items`;
  if (typeof data.status === "number") return `${data.status}`;
  if (typeof data.requests === "number") return `${data.requests} req`;
  if (typeof data.totalLength === "number") return `${data.totalLength} chars`;
  return "DONE";
}

interface ToolActivityFeedProps {
  events: ToolResult[];
  streamStatus: ToolStreamStatus;
}

const MAX_VISIBLE = 8;

export function ToolActivityFeed({ events, streamStatus }: ToolActivityFeedProps) {
  const slice = events.slice(-MAX_VISIBLE);
  const streamOk = streamStatus === "open";
  const streamBusy = streamStatus === "connecting";

  return (
    <div className="hud-feed" role="log" aria-live="polite" aria-label="Tool activity">
      <div className="hud-feed__top">
        <div className="hud-feed__label">OPS TELEMETRY</div>
        <div
          className={`hud-feed__stream-dot ${streamOk ? "hud-feed__stream-dot--live" : ""} ${streamBusy ? "hud-feed__stream-dot--busy" : ""}`}
          title={
            streamOk
              ? "WebSocket connected"
              : streamBusy
                ? "Connecting to tool stream"
                : "Reconnecting…"
          }
        />
        <span className="hud-feed__stream-label">
          {streamOk ? "STREAM UP" : streamBusy ? "CONNECTING" : "OFFLINE"}
        </span>
      </div>

      {slice.length === 0 ? (
        <div className="hud-feed__empty">
          <span className="hud-feed__empty-line" />
          <p>
            {streamOk
              ? "Listening for tool webhooks. Trigger JARVIS or POST to /api/tool/…"
              : "Establishing link to Workers…"}
          </p>
        </div>
      ) : (
        <div className="hud-feed__track">
          {slice.map((ev, i) => {
            const meta = toolMetaFor(ev.tool);
            const err = typeof ev.data.error === "string";
            const accent =
              ev.tool in TOOL_META ? (`hud-accent--${ev.tool}` as const) : "hud-accent--unknown";
            return (
              <div
                key={`${ev.timestamp}-${i}-${ev.tool}`}
                className={`hud-feed__chip ${err ? "hud-feed__chip--error" : ""} ${accent}`}
                style={{ animationDelay: `${i * 45}ms` }}
              >
                <span className="hud-feed__chip-icon" aria-hidden>
                  {meta.icon}
                </span>
                <span className="hud-feed__chip-main">
                  <span className="hud-feed__chip-title">{meta.short}</span>
                  <span className="hud-feed__chip-outcome">{outcomeLabel(ev.data)}</span>
                </span>
                <span className="hud-feed__chip-time">{formatTime(ev.timestamp)}</span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
