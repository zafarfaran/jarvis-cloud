import { PanelError } from "./PanelBody";

interface HealthPanelProps {
  data: Record<string, unknown>;
}

export function HealthPanel({ data }: HealthPanelProps) {
  const err = data.error;
  if (typeof err === "string") {
    return <PanelError message={err} />;
  }

  const status = data.status as number;
  const statusText = data.statusText as string;
  const latencyMs = data.latencyMs as number;
  const healthy = data.healthy as boolean;
  const url = data.url as string;

  const latencyClass =
    latencyMs < 200 ? "hud-health__latency--good" : latencyMs < 500 ? "hud-health__latency--mid" : "hud-health__latency--bad";

  return (
    <div className="hud-health">
      <div className="hud-health__url" title={url}>
        {url}
      </div>
      <div className="hud-health__status-row">
        <span
          className={`hud-health__code ${healthy ? "hud-health__code--ok" : "hud-health__code--bad"}`}
        >
          {status}
        </span>
        <span className="hud-health__text">{statusText}</span>
      </div>
      <div className="hud-health__latency-label">ROUND TRIP</div>
      <div className="hud-health__latency-row">
        <span className={`hud-health__latency ${latencyClass}`}>{latencyMs}ms</span>
        <div className="hud-health__latency-bar">
          <div
            className={`hud-health__latency-bar-fill ${latencyClass}`}
            style={{ width: `${Math.min(100, (latencyMs / 800) * 100)}%` }}
          />
        </div>
      </div>
    </div>
  );
}
