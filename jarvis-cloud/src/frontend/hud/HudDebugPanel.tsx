import { isHudDebugEnabled } from "./debugHud";
import type { HudStreamDiagnostics } from "./useToolResults";

interface HudDebugPanelProps {
  snapshot: HudStreamDiagnostics;
}

export function HudDebugPanel({ snapshot }: HudDebugPanelProps) {
  if (!isHudDebugEnabled()) return null;

  return (
    <div className="hud-debug-panel" aria-label="HUD diagnostics">
      <div className="hud-debug-panel__title">JARVIS HUD DEBUG</div>
      {snapshot.hostMismatchHint && (
        <div className="hud-debug-panel__warn" role="alert">
          {snapshot.hostMismatchHint}
        </div>
      )}
      <dl className="hud-debug-panel__dl">
        <dt>Tool stream origin</dt>
        <dd className="hud-debug-panel__mono">{snapshot.toolStreamHttpOrigin}</dd>
        <dt>WebSocket URL</dt>
        <dd className="hud-debug-panel__mono">{snapshot.wsUrl}</dd>
        <dt>Stream</dt>
        <dd>{snapshot.streamStatus}</dd>
        <dt>Tool results (state)</dt>
        <dd>{snapshot.resultsCount}</dd>
        <dt>Orbital panels</dt>
        <dd>{snapshot.panelsCount}</dd>
        {snapshot.lastClose && (
          <>
            <dt>Last WS close</dt>
            <dd>
              code {snapshot.lastClose.code}
              {snapshot.lastClose.reason ? ` · ${snapshot.lastClose.reason}` : ""}
            </dd>
          </>
        )}
        {snapshot.lastError && (
          <>
            <dt>Last error</dt>
            <dd className="hud-debug-panel__err">{snapshot.lastError}</dd>
          </>
        )}
        {snapshot.lastMessageSummary && (
          <>
            <dt>Last WS payload</dt>
            <dd className="hud-debug-panel__mono hud-debug-panel__wrap">{snapshot.lastMessageSummary}</dd>
          </>
        )}
      </dl>
      <div className="hud-debug-panel__log">
        {snapshot.logLines.map((line, i) => (
          <div key={i} className="hud-debug-panel__log-line">
            {line}
          </div>
        ))}
      </div>
      <p className="hud-debug-panel__hint">
        Prod: add <code>?debug=1</code> or <code>localStorage.setItem(&apos;JARVIS_DEBUG&apos;,&apos;1&apos;)</code>
      </p>
    </div>
  );
}
