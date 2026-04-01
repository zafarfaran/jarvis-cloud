import { PanelError } from "./PanelBody";

interface DiagnosticsPanelProps {
  tool: string;
  data: Record<string, unknown>;
}

export function DiagnosticsPanel({ tool, data }: DiagnosticsPanelProps) {
  const err = data.error;
  if (typeof err === "string") {
    return <PanelError message={err} />;
  }

  if (tool === "get_worker_versions") {
    const worker = data.worker as string;
    const versions = (data.versions as Array<{ id: string; number: number }> | undefined) ?? [];

    return (
      <div className="hud-diagnostics">
        <div className="hud-diagnostics__target">{worker}</div>
        <ul className="hud-diagnostics__versions">
          {versions.length === 0 ? (
            <li className="hud-diagnostics__empty">No versions returned</li>
          ) : (
            versions.map((v, i) => (
              <li key={v.id} className="hud-diagnostics__ver" style={{ animationDelay: `${60 + i * 40}ms` }}>
                <span className="hud-diagnostics__ver-num">#{v.number}</span>
                <span className="hud-diagnostics__ver-id" title={v.id}>
                  {v.id.slice(0, 14)}
                  {v.id.length > 14 ? "…" : ""}
                </span>
              </li>
            ))
          )}
        </ul>
      </div>
    );
  }

  const worker = data.worker as string;
  const content = (data.content as string) ?? "";
  const truncated = data.truncated === true;
  const totalLength = data.totalLength as number | undefined;

  return (
    <div className="hud-diagnostics hud-diagnostics--script">
      <div className="hud-diagnostics__target">
        {worker}
        {typeof totalLength === "number" && (
          <span className="hud-diagnostics__meta">
            {totalLength.toLocaleString()} chars
            {truncated ? " · truncated" : ""}
          </span>
        )}
      </div>
      <pre className="hud-diagnostics__pre">{content || "—"}</pre>
    </div>
  );
}
