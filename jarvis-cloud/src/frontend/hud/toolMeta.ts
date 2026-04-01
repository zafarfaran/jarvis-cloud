import type { ToolName } from "./types";

export const TOOL_META: Record<
  ToolName,
  { title: string; short: string; icon: string }
> = {
  list_workers: { title: "WORKER REGISTRY", short: "Workers", icon: "◇" },
  get_analytics: { title: "TRAFFIC ANALYTICS", short: "Analytics", icon: "▣" },
  health_check: { title: "ENDPOINT PULSE", short: "Health", icon: "◎" },
  deploy_worker: { title: "DEPLOY PIPELINE", short: "Deploy", icon: "▸" },
  rollback_worker: { title: "VERSION ROLLBACK", short: "Rollback", icon: "◂" },
  get_worker_versions: { title: "DEPLOYMENT HISTORY", short: "Versions", icon: "⧉" },
  get_worker_script: { title: "SCRIPT SNAPSHOT", short: "Source", icon: "⌗" },
};

const UNKNOWN_META = { title: "TOOL PAYLOAD", short: "Tool", icon: "◆" };

export function toolMetaFor(tool: string): { title: string; short: string; icon: string } {
  return TOOL_META[tool as ToolName] ?? { ...UNKNOWN_META, short: tool.slice(0, 18) };
}
