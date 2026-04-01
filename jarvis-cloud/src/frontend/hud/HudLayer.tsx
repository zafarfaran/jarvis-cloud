import { useEffect, useRef, useState } from "react";
import type { PanelState, ToolResult } from "./types";
import {
  ORBITAL_SLOTS,
  MAX_FULL_PANELS,
  ACTIVE_DURATION_MS,
  MATERIALIZE_DURATION_MS,
  formatCompact,
  toolResultToPanel,
} from "./types";
import { HudPanel } from "./HudPanel";
import { AnalyticsPanel } from "./AnalyticsPanel";
import { WorkerListPanel } from "./WorkerListPanel";
import { HealthPanel } from "./HealthPanel";
import { DeployPanel } from "./DeployPanel";
import { DiagnosticsPanel } from "./DiagnosticsPanel";
import { GenericToolPanel } from "./GenericToolPanel";
import type { ToolStreamStatus } from "./useToolResults";
import { hudDebugLog } from "./debugHud";

interface HudLayerProps {
  toolResults: ToolResult[];
  orbCenter: { x: number; y: number };
  orbRadius: number;
  streamStatus: ToolStreamStatus;
  onPanelsCount?: (count: number) => void;
}

function getPanelContent(panel: PanelState) {
  switch (panel.tool) {
    case "get_analytics":
      return <AnalyticsPanel data={panel.data} />;
    case "list_workers":
      return <WorkerListPanel data={panel.data} />;
    case "health_check":
      return <HealthPanel data={panel.data} />;
    case "deploy_worker":
    case "rollback_worker":
      return <DeployPanel data={panel.data} tool={panel.tool} />;
    case "get_worker_versions":
    case "get_worker_script":
      return <DiagnosticsPanel tool={panel.tool} data={panel.data} />;
    default:
      return <GenericToolPanel data={panel.data} />;
  }
}

export function HudLayer({
  toolResults,
  orbCenter,
  orbRadius,
  streamStatus,
  onPanelsCount,
}: HudLayerProps) {
  const [panels, setPanels] = useState<PanelState[]>([]);
  const processedCount = useRef(0);
  const timersRef = useRef<Set<ReturnType<typeof setTimeout>>>(new Set());

  useEffect(() => {
    onPanelsCount?.(panels.length);
  }, [panels, onPanelsCount]);

  useEffect(() => {
    if (toolResults.length <= processedCount.current) return;

    const newResults = toolResults.slice(processedCount.current);
    processedCount.current = toolResults.length;

    const newPanels = newResults.map((r) =>
      toolResultToPanel(r.tool, r.data, r.timestamp)
    );

    hudDebugLog("HudLayer: applying tool results", {
      batchSize: newResults.length,
      tools: newResults.map((r) => r.tool),
      panelIds: newPanels.map((p) => p.id),
    });

    setPanels((prev) => {
      let updated = [...prev];
      for (const panel of newPanels) {
        const existingIdx = updated.findIndex((p) => p.tool === panel.tool);
        if (existingIdx >= 0) {
          updated[existingIdx] = {
            ...panel,
            slotIndex: updated[existingIdx].slotIndex,
          };
        } else {
          const usedSlots = new Set(
            updated.filter((p) => p.phase !== "compact").map((p) => p.slotIndex)
          );
          let slotIndex = 0;
          for (let i = 0; i < ORBITAL_SLOTS.length; i++) {
            if (!usedSlots.has(i)) {
              slotIndex = i;
              break;
            }
          }

          const activePanels = updated.filter((p) => p.phase === "active");
          if (activePanels.length >= MAX_FULL_PANELS && activePanels.length > 0) {
            const oldest = activePanels[0];
            updated = updated.map((p) =>
              p.id === oldest.id ? { ...p, phase: "compact" as const } : p
            );
            slotIndex = oldest.slotIndex;
          }

          updated.push({ ...panel, slotIndex });
        }
      }
      return updated;
    });

    for (const panel of newPanels) {
      const materializeTimer = setTimeout(() => {
        setPanels((prev) =>
          prev.map((p) =>
            p.id === panel.id && p.phase === "materialize"
              ? { ...p, phase: "active" as const }
              : p
          )
        );
      }, MATERIALIZE_DURATION_MS);
      timersRef.current.add(materializeTimer);

      const compactTimer = setTimeout(() => {
        setPanels((prev) =>
          prev.map((p) =>
            p.id === panel.id && p.phase === "active"
              ? { ...p, phase: "compact" as const }
              : p
          )
        );
      }, MATERIALIZE_DURATION_MS + ACTIVE_DURATION_MS);
      timersRef.current.add(compactTimer);
    }
  }, [toolResults]);

  useEffect(() => {
    return () => {
      for (const timer of timersRef.current) {
        clearTimeout(timer);
      }
    };
  }, []);

  function getPosition(panel: PanelState): { x: number; y: number } {
    const slot = ORBITAL_SLOTS[panel.slotIndex % ORBITAL_SLOTS.length];
    const angleRad = (slot.angle * Math.PI) / 180;
    const distance =
      panel.phase === "compact" ? orbRadius + 96 : orbRadius + 184;

    return {
      x: orbCenter.x + Math.cos(angleRad) * distance,
      y: orbCenter.y + Math.sin(angleRad) * distance,
    };
  }

  const streamLabel =
    streamStatus === "open"
      ? "LIVE"
      : streamStatus === "connecting"
        ? "LINKING…"
        : "RECONNECTING";

  return (
    <div
      className="hud-layer"
      style={{
        position: "absolute",
        inset: 0,
        pointerEvents: "none",
        zIndex: 8,
      }}
    >
      {panels.length === 0 && (
        <div className="hud-orbit-placeholder" aria-hidden>
          <div className="hud-orbit-placeholder__ring" />
          <div className="hud-orbit-placeholder__text">
            <span className="hud-orbit-placeholder__tag">{streamLabel}</span>
            <span className="hud-orbit-placeholder__hint">
              Tool cards appear here when JARVIS runs webhooks
            </span>
          </div>
        </div>
      )}
      {panels.map((panel) => {
        const pos = getPosition(panel);
        const isCompact = panel.phase === "compact";
        return (
          <HudPanel
            key={panel.id}
            tool={panel.tool}
            phase={panel.phase}
            compact={isCompact}
            compactLabel={formatCompact(panel.tool, panel.data)}
            x={pos.x}
            y={pos.y}
          >
            {getPanelContent(panel)}
          </HudPanel>
        );
      })}
    </div>
  );
}
