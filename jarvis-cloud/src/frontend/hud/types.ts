export type ToolName =
  | "get_analytics"
  | "list_workers"
  | "health_check"
  | "deploy_worker"
  | "rollback_worker"
  | "get_worker_versions"
  | "get_worker_script";

export type PanelPhase = "materialize" | "active" | "compact";

export interface ToolResult {
  /** Webhook tool name from the Worker (may include future tools). */
  tool: string;
  data: Record<string, unknown>;
  timestamp: number;
}

export interface PanelState {
  id: string;
  tool: string;
  data: Record<string, unknown>;
  phase: PanelPhase;
  slotIndex: number;
  createdAt: number;
}

// Orbital slot positions (angle in degrees from top, clockwise)
export const ORBITAL_SLOTS = [
  { angle: 45, label: "top-right" },
  { angle: 135, label: "bottom-right" },
  { angle: 225, label: "bottom-left" },
  { angle: 315, label: "top-left" },
] as const;

export const MAX_FULL_PANELS = 4;
export const ACTIVE_DURATION_MS = 12000;
export const MATERIALIZE_DURATION_MS = 650;

function formatNumber(n: number): string {
  if (n >= 1000000) return `${(n / 1000000).toFixed(1)}M`;
  if (n >= 1000) return `${(n / 1000).toFixed(1)}k`;
  return String(n);
}

export function formatCompact(tool: string, data: Record<string, unknown>): string {
  if (typeof data.error === "string") return "error";
  switch (tool as ToolName) {
    case "get_analytics":
      return `${formatNumber(data.requests as number)} req · ${data.errorRate} err`;
    case "list_workers":
      return `${data.count} workers`;
    case "health_check":
      return `${data.status} · ${data.latencyMs}ms`;
    case "deploy_worker":
      return data.success === false ? "failed" : "deployed ✓";
    case "rollback_worker":
      return data.success === false ? "failed" : "rolled back ✓";
    case "get_worker_versions":
      return `${data.count ?? 0} versions`;
    case "get_worker_script":
      return data.truncated ? "source · truncated" : "source ✓";
    default:
      return "payload";
  }
}

let panelCounter = 0;

export function toolResultToPanel(
  tool: string,
  data: Record<string, unknown>,
  timestamp: number
): PanelState {
  return {
    id: `panel-${++panelCounter}`,
    tool,
    data,
    phase: "materialize",
    slotIndex: -1,
    createdAt: timestamp,
  };
}
