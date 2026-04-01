import { PanelError } from "./PanelBody";

interface AnalyticsPanelProps {
  data: Record<string, unknown>;
}

export function AnalyticsPanel({ data }: AnalyticsPanelProps) {
  const err = data.error;
  if (typeof err === "string") {
    return <PanelError message={err} />;
  }

  const requests = data.requests as number;
  const errors = data.errors as number;
  const errorRate = data.errorRate as string;
  const cpuP50 = data.cpuTimeP50 as string;
  const cpuP99 = data.cpuTimeP99 as string;
  const worker = data.worker as string;
  const period = data.period as string;

  const maxVal = Math.max(requests ?? 0, 1);
  const errBarWidth = Math.max(((errors ?? 0) / maxVal) * 100, 2);
  const reqPct = 100;

  return (
    <div className="hud-analytics">
      <div className="hud-analytics__target">
        <span className="hud-analytics__worker">{worker}</span>
        <span className="hud-analytics__period">{period}</span>
      </div>
      <div className="hud-analytics__metric">
        <div className="hud-analytics__metric-label">REQUESTS</div>
        <div className="hud-analytics__bar-track">
          <div
            className="hud-analytics__bar-fill hud-analytics__bar-fill--req"
            style={{ width: `${reqPct}%` }}
          />
        </div>
        <div className="hud-analytics__metric-value">{(requests ?? 0).toLocaleString()}</div>
      </div>
      <div className="hud-analytics__metric">
        <div className="hud-analytics__metric-label">ERRORS</div>
        <div className="hud-analytics__bar-track">
          <div
            className={`hud-analytics__bar-fill ${(errors ?? 0) > 0 ? "hud-analytics__bar-fill--err" : "hud-analytics__bar-fill--req"}`}
            style={{ width: `${errBarWidth}%` }}
          />
        </div>
        <div
          className={`hud-analytics__metric-value ${(errors ?? 0) > 0 ? "hud-analytics__metric-value--warn" : ""}`}
        >
          {errorRate}
        </div>
      </div>
      <div className="hud-analytics__latency">
        <span>P50 {cpuP50}</span>
        <span className="hud-analytics__latency-div">·</span>
        <span>P99 {cpuP99}</span>
        {typeof data.subrequests === "number" && data.subrequests > 0 && (
          <>
            <span className="hud-analytics__latency-div">·</span>
            <span>subreq {data.subrequests.toLocaleString()}</span>
          </>
        )}
      </div>
    </div>
  );
}
