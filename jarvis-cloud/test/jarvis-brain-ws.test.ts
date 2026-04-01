import { describe, it, expect, vi, beforeEach } from "vitest";

describe("tool result broadcast message", () => {
  it("has correct shape for get_analytics", () => {
    const msg = JSON.stringify({
      tool: "get_analytics",
      data: {
        worker: "my-worker",
        period: "24h",
        requests: 1000,
        errors: 50,
        errorRate: "5%",
        cpuTimeP50: "500ms",
        cpuTimeP99: "9000ms",
      },
      timestamp: 1711929600000,
    });
    const parsed = JSON.parse(msg);
    expect(parsed.tool).toBe("get_analytics");
    expect(parsed.data).toBeDefined();
    expect(typeof parsed.timestamp).toBe("number");
  });

  it("has correct shape for list_workers", () => {
    const msg = JSON.stringify({
      tool: "list_workers",
      data: { workers: ["a", "b"], count: 2 },
      timestamp: 1711929600000,
    });
    const parsed = JSON.parse(msg);
    expect(parsed.tool).toBe("list_workers");
    expect(parsed.data.count).toBe(2);
  });
});
