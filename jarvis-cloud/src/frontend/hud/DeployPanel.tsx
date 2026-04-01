import { PanelError } from "./PanelBody";

interface DeployPanelProps {
  data: Record<string, unknown>;
  tool: "deploy_worker" | "rollback_worker";
}

export function DeployPanel({ data, tool }: DeployPanelProps) {
  const err = data.error;
  if (typeof err === "string") {
    return <PanelError message={err} />;
  }

  const worker = data.worker as string;
  const success = data.success as boolean;

  if (tool === "rollback_worker") {
    const rolledBackTo = data.rolledBackToVersion as string;
    return (
      <div className="hud-deploy">
        <div className="hud-deploy__context">ROLLBACK · {worker}</div>
        <div className="hud-deploy__result">
          <span className={`hud-deploy__mark ${success ? "hud-deploy__mark--ok" : "hud-deploy__mark--bad"}`}>
            {success ? "✓" : "✗"}
          </span>
          <span className="hud-deploy__label">{success ? "REVERTED" : "FAILED"}</span>
        </div>
        <div className="hud-deploy__field-label">VERSION ID</div>
        <div className="hud-deploy__mono">{rolledBackTo?.slice(0, 14)}…</div>
      </div>
    );
  }

  const versionId = data.versionId as string;
  return (
    <div className="hud-deploy">
      <div className="hud-deploy__context">DEPLOY · {worker}</div>
      <div className="hud-deploy__result">
        <span className={`hud-deploy__mark ${success ? "hud-deploy__mark--ok" : "hud-deploy__mark--bad"}`}>
          {success ? "✓" : "✗"}
        </span>
        <span className="hud-deploy__label">{success ? "LIVE" : "FAILED"}</span>
      </div>
      <div className="hud-deploy__field-label">VERSION ID</div>
      <div className="hud-deploy__mono">{versionId?.slice(0, 14)}…</div>
    </div>
  );
}
