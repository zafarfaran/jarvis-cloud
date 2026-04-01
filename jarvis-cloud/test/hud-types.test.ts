import { describe, it, expect } from "vitest";
import { formatCompact, toolResultToPanel } from "../src/frontend/hud/types";

describe("formatCompact", () => {
  it("formats analytics compact string", () => {
    const result = formatCompact("get_analytics", {
      worker: "my-worker",
      period: "24h",
      requests: 1234,
      errors: 5,
      errorRate: "0.4%",
      cpuTimeP50: "12ms",
      cpuTimeP99: "89ms",
    });
    expect(result).toBe("1.2k req · 0.4% err");
  });

  it("formats list_workers compact string", () => {
    const result = formatCompact("list_workers", {
      workers: ["a", "b", "c"],
      count: 3,
    });
    expect(result).toBe("3 workers");
  });

  it("formats health_check compact string", () => {
    const result = formatCompact("health_check", {
      url: "https://example.com",
      status: 200,
      statusText: "OK",
      latencyMs: 34,
      healthy: true,
    });
    expect(result).toBe("200 · 34ms");
  });

  it("formats deploy_worker compact string", () => {
    const result = formatCompact("deploy_worker", {
      success: true,
      worker: "my-worker",
      versionId: "abc123",
      message: "deployed",
    });
    expect(result).toBe("deployed ✓");
  });

  it("formats rollback_worker compact string", () => {
    const result = formatCompact("rollback_worker", {
      success: true,
      worker: "my-worker",
      rolledBackToVersion: "ver-prev",
      message: "rolled back",
    });
    expect(result).toBe("rolled back ✓");
  });

  it("formats get_worker_versions compact string", () => {
    expect(formatCompact("get_worker_versions", { count: 4, worker: "w" })).toBe("4 versions");
  });

  it("formats get_worker_script compact string", () => {
    expect(formatCompact("get_worker_script", { truncated: true })).toBe("source · truncated");
    expect(formatCompact("get_worker_script", { truncated: false })).toBe("source ✓");
  });
});

describe("toolResultToPanel", () => {
  it("creates a panel state from a tool result", () => {
    const panel = toolResultToPanel("get_analytics", { requests: 100 }, Date.now());
    expect(panel.tool).toBe("get_analytics");
    expect(panel.data).toEqual({ requests: 100 });
    expect(panel.phase).toBe("materialize");
    expect(typeof panel.id).toBe("string");
  });
});
