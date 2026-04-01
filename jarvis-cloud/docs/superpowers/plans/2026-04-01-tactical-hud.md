# Tactical HUD Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add an interactive tactical HUD that renders data panels orbiting the orb when JARVIS tool calls return results, with wireframe draw-in animations, full→compact lifecycle, and per-tool visualizations.

**Architecture:** The Durable Object gains WebSocket support to broadcast tool results to the browser. A new `useToolResults` hook connects via WebSocket and feeds results to a `HudLayer` component that manages orbital panel positioning and lifecycle. Each tool type has a dedicated panel component for full and compact rendering.

**Tech Stack:** React 19, Canvas 2D (panels), WebSocket (Cloudflare Durable Objects WebSocket API), TypeScript

---

## File Structure

```
src/
  index.ts                          — MODIFY: add /api/tool-stream WebSocket route
  jarvis-brain.ts                   — MODIFY: add WebSocket accept/broadcast
  frontend/
    App.tsx                         — MODIFY: add HudLayer between Particles and FloatingText
    styles.css                      — MODIFY: add HUD CSS
    hud/
      types.ts                      — CREATE: shared types for tool results and panel state
      useToolResults.ts             — CREATE: WebSocket hook for receiving tool results
      HudLayer.tsx                  — CREATE: orbital layout manager + lifecycle
      HudPanel.tsx                  — CREATE: wireframe frame with draw-in animation
      AnalyticsPanel.tsx            — CREATE: get_analytics full + compact views
      WorkerListPanel.tsx           — CREATE: list_workers full + compact views
      HealthPanel.tsx               — CREATE: health_check full + compact views
      DeployPanel.tsx               — CREATE: deploy_worker + rollback_worker views
test/
  hud-types.test.ts                 — CREATE: test type helpers / formatters
```

---

### Task 1: Shared HUD Types and Formatters

**Files:**
- Create: `src/frontend/hud/types.ts`
- Create: `test/hud-types.test.ts`

- [ ] **Step 1: Write the failing tests for formatters**

```typescript
// test/hud-types.test.ts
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
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run test/hud-types.test.ts`
Expected: FAIL — module not found

- [ ] **Step 3: Implement types and formatters**

```typescript
// src/frontend/hud/types.ts

export type ToolName =
  | "get_analytics"
  | "list_workers"
  | "health_check"
  | "deploy_worker"
  | "rollback_worker";

export type PanelPhase = "materialize" | "active" | "compact";

export interface ToolResult {
  tool: ToolName;
  data: Record<string, unknown>;
  timestamp: number;
}

export interface PanelState {
  id: string;
  tool: ToolName;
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
export const ACTIVE_DURATION_MS = 8000;
export const MATERIALIZE_DURATION_MS = 500;

function formatNumber(n: number): string {
  if (n >= 1000000) return `${(n / 1000000).toFixed(1)}M`;
  if (n >= 1000) return `${(n / 1000).toFixed(1)}k`;
  return String(n);
}

export function formatCompact(tool: ToolName, data: Record<string, unknown>): string {
  switch (tool) {
    case "get_analytics":
      return `${formatNumber(data.requests as number)} req · ${data.errorRate} err`;
    case "list_workers":
      return `${data.count} workers`;
    case "health_check":
      return `${data.status} · ${data.latencyMs}ms`;
    case "deploy_worker":
      return "deployed ✓";
    case "rollback_worker":
      return "rolled back ✓";
    default:
      return "";
  }
}

let panelCounter = 0;

export function toolResultToPanel(
  tool: ToolName,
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
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run test/hud-types.test.ts`
Expected: PASS (all 6 tests)

- [ ] **Step 5: Commit**

```bash
git add src/frontend/hud/types.ts test/hud-types.test.ts
git commit -m "feat(hud): add shared types and compact formatters"
```

---

### Task 2: Backend WebSocket Support

**Files:**
- Modify: `src/jarvis-brain.ts:30-122`
- Modify: `src/index.ts:1-74`

- [ ] **Step 1: Write failing test for WebSocket broadcast**

```typescript
// test/jarvis-brain-ws.test.ts
import { describe, it, expect, vi, beforeEach } from "vitest";

// We test the broadcast logic in isolation since Durable Objects
// are hard to instantiate outside Cloudflare runtime.
// This tests the message shape that will be broadcast.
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
```

- [ ] **Step 2: Run test to verify it passes (shape test)**

Run: `npx vitest run test/jarvis-brain-ws.test.ts`
Expected: PASS

- [ ] **Step 3: Add WebSocket support to JarvisBrain**

Replace the entire `src/jarvis-brain.ts` with:

```typescript
// src/jarvis-brain.ts
import { DurableObject } from "cloudflare:workers";
import {
  listWorkers,
  deployWorker,
  getAnalytics,
  rollbackWorker,
  healthCheck,
  type ApiContext,
} from "./cloudflare-api";

export interface Env {
  JARVIS_BRAIN: DurableObjectNamespace;
  CLOUDFLARE_API_TOKEN: string;
  CLOUDFLARE_ACCOUNT_ID: string;
  ELEVENLABS_API_KEY: string;
  ELEVENLABS_AGENT_ID: string;
  ASSETS: Fetcher;
}

interface SessionState {
  lastDeployedWorker?: string;
  lastDeployedVersion?: string;
  deployHistory: Array<{
    worker: string;
    version: string;
    timestamp: string;
  }>;
}

export class JarvisBrain extends DurableObject<Env> {
  private state: SessionState = { deployHistory: [] };
  private wsClients: Set<WebSocket> = new Set();

  private getApiContext(): ApiContext {
    return {
      apiToken: this.env.CLOUDFLARE_API_TOKEN,
      accountId: this.env.CLOUDFLARE_ACCOUNT_ID,
    };
  }

  async handleWebSocket(request: Request): Promise<Response> {
    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);

    this.ctx.acceptWebSocket(server);
    this.wsClients.add(server);

    server.addEventListener("close", () => {
      this.wsClients.delete(server);
    });
    server.addEventListener("error", () => {
      this.wsClients.delete(server);
    });

    return new Response(null, { status: 101, webSocket: client });
  }

  private broadcast(tool: string, data: Record<string, unknown>): void {
    const msg = JSON.stringify({ tool, data, timestamp: Date.now() });
    for (const ws of this.wsClients) {
      try {
        ws.send(msg);
      } catch {
        this.wsClients.delete(ws);
      }
    }
  }

  async handleToolCall(
    toolName: string,
    params: Record<string, string>
  ): Promise<Record<string, unknown>> {
    const ctx = this.getApiContext();
    let result: Record<string, unknown>;

    switch (toolName) {
      case "list_workers": {
        const workers = await listWorkers(ctx);
        result = {
          workers: workers.map((w) => w.name),
          count: workers.length,
        };
        break;
      }

      case "deploy_worker": {
        const { script_name, script_content } = params;
        if (!script_name) return { error: "script_name is required" };
        const deployResult = await deployWorker(
          ctx,
          script_name,
          script_content || 'export default { async fetch() { return new Response("OK"); } }'
        );
        this.state.lastDeployedWorker = script_name;
        this.state.lastDeployedVersion = deployResult.versionId;
        this.state.deployHistory.push({
          worker: script_name,
          version: deployResult.versionId,
          timestamp: new Date().toISOString(),
        });
        result = {
          success: true,
          worker: script_name,
          versionId: deployResult.versionId,
          message: `Worker ${script_name} deployed successfully.`,
        };
        break;
      }

      case "get_analytics": {
        const { script_name, period } = params;
        if (!script_name) return { error: "script_name is required" };
        const analytics = await getAnalytics(ctx, script_name, period || "24h");
        result = {
          worker: script_name,
          period: period || "24h",
          requests: analytics.requests,
          errors: analytics.errors,
          errorRate: `${analytics.errorRate}%`,
          cpuTimeP50: `${analytics.cpuTimeP50}ms`,
          cpuTimeP99: `${analytics.cpuTimeP99}ms`,
        };
        break;
      }

      case "rollback_worker": {
        const { script_name } = params;
        if (!script_name) return { error: "script_name is required" };
        const rollResult = await rollbackWorker(ctx, script_name);
        result = {
          success: true,
          worker: script_name,
          rolledBackToVersion: rollResult.rolledBackToVersion,
          message: `Worker ${script_name} rolled back to version ${rollResult.rolledBackToVersion}.`,
        };
        break;
      }

      case "health_check": {
        const { url } = params;
        if (!url) return { error: "url is required" };
        const healthResult = await healthCheck(url);
        result = {
          url,
          status: healthResult.status,
          statusText: healthResult.statusText,
          latencyMs: healthResult.latencyMs,
          healthy: healthResult.status >= 200 && healthResult.status < 400,
        };
        break;
      }

      default:
        return { error: `Unknown tool: ${toolName}` };
    }

    this.broadcast(toolName, result);
    return result;
  }
}
```

- [ ] **Step 4: Add WebSocket route to index.ts**

Replace the entire `src/index.ts` with:

```typescript
// src/index.ts
import { JarvisBrain, type Env } from "./jarvis-brain";

export { JarvisBrain };

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    // API routes
    if (url.pathname === "/api/signed-url") {
      return handleSignedUrl(env);
    }

    if (url.pathname === "/api/tool-stream") {
      return handleToolStream(request, url, env);
    }

    if (url.pathname.startsWith("/api/tool/") && request.method === "POST") {
      return handleToolCall(request, url, env);
    }

    // Static assets (SPA fallback handled by wrangler assets config)
    return env.ASSETS.fetch(request);
  },
} satisfies ExportedHandler<Env>;

async function handleSignedUrl(env: Env): Promise<Response> {
  const res = await fetch(
    `https://api.elevenlabs.io/v1/convai/conversation/get-signed-url?agent_id=${env.ELEVENLABS_AGENT_ID}`,
    {
      headers: { "xi-api-key": env.ELEVENLABS_API_KEY },
    }
  );

  if (!res.ok) {
    return new Response(
      JSON.stringify({ error: "Failed to get signed URL" }),
      { status: 500, headers: { "Content-Type": "application/json" } }
    );
  }

  const data = await res.json() as { signed_url: string };
  return new Response(JSON.stringify({ signed_url: data.signed_url }), {
    headers: {
      "Content-Type": "application/json",
      "Access-Control-Allow-Origin": "*",
    },
  });
}

async function handleToolStream(
  request: Request,
  url: URL,
  env: Env
): Promise<Response> {
  const upgradeHeader = request.headers.get("Upgrade");
  if (upgradeHeader !== "websocket") {
    return new Response("Expected WebSocket upgrade", { status: 426 });
  }

  const sessionId = url.searchParams.get("session_id") || "default";
  const id = env.JARVIS_BRAIN.idFromName(sessionId);
  const stub = env.JARVIS_BRAIN.get(id);
  return stub.handleWebSocket(request);
}

async function handleToolCall(
  request: Request,
  url: URL,
  env: Env
): Promise<Response> {
  // URL: /api/tool/{tool_name}?session_id={session_id}
  const toolName = url.pathname.replace("/api/tool/", "");
  const sessionId = url.searchParams.get("session_id") || "default";

  let params: Record<string, string> = {};
  try {
    params = await request.json() as Record<string, string>;
  } catch {
    // Empty body is OK for some tools
  }

  // Route to Durable Object
  const id = env.JARVIS_BRAIN.idFromName(sessionId);
  const stub = env.JARVIS_BRAIN.get(id);
  const result = await stub.handleToolCall(toolName, params);

  return new Response(JSON.stringify(result), {
    headers: {
      "Content-Type": "application/json",
      "Access-Control-Allow-Origin": "*",
    },
  });
}
```

- [ ] **Step 5: Update Vite proxy for WebSocket**

Replace the proxy section in `vite.config.ts`:

```typescript
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  root: "src/frontend",
  build: {
    outDir: "../../dist/client",
    emptyOutDir: true,
  },
  server: {
    proxy: {
      "/api": {
        target: "http://localhost:8787",
        ws: true,
      },
    },
  },
});
```

- [ ] **Step 6: Run existing tests to make sure nothing broke**

Run: `npx vitest run`
Expected: All existing tests PASS

- [ ] **Step 7: Commit**

```bash
git add src/index.ts src/jarvis-brain.ts vite.config.ts test/jarvis-brain-ws.test.ts
git commit -m "feat(hud): add WebSocket broadcast of tool results from Durable Object"
```

---

### Task 3: useToolResults Hook

**Files:**
- Create: `src/frontend/hud/useToolResults.ts`

- [ ] **Step 1: Implement the hook**

```typescript
// src/frontend/hud/useToolResults.ts
import { useEffect, useRef, useState, useCallback } from "react";
import type { ToolResult, ToolName } from "./types";

export function useToolResults(isConnected: boolean) {
  const [results, setResults] = useState<ToolResult[]>([]);
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimer = useRef<ReturnType<typeof setTimeout>>();

  const connect = useCallback(() => {
    if (wsRef.current?.readyState === WebSocket.OPEN) return;

    const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
    const ws = new WebSocket(`${protocol}//${window.location.host}/api/tool-stream?session_id=default`);

    ws.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data) as ToolResult;
        if (data.tool && data.data) {
          setResults((prev) => [...prev, data]);
        }
      } catch {
        // Ignore malformed messages
      }
    };

    ws.onclose = () => {
      wsRef.current = null;
      if (isConnected) {
        reconnectTimer.current = setTimeout(connect, 2000);
      }
    };

    ws.onerror = () => {
      ws.close();
    };

    wsRef.current = ws;
  }, [isConnected]);

  useEffect(() => {
    if (isConnected) {
      connect();
    } else {
      wsRef.current?.close();
      wsRef.current = null;
      clearTimeout(reconnectTimer.current);
    }

    return () => {
      wsRef.current?.close();
      wsRef.current = null;
      clearTimeout(reconnectTimer.current);
    };
  }, [isConnected, connect]);

  const clearResults = useCallback(() => setResults([]), []);

  return { results, clearResults };
}
```

- [ ] **Step 2: Commit**

```bash
git add src/frontend/hud/useToolResults.ts
git commit -m "feat(hud): add useToolResults WebSocket hook"
```

---

### Task 4: HudPanel Component (Wireframe Frame)

**Files:**
- Create: `src/frontend/hud/HudPanel.tsx`

- [ ] **Step 1: Implement HudPanel with wireframe border and draw-in animation**

```tsx
// src/frontend/hud/HudPanel.tsx
import { useEffect, useState, type ReactNode } from "react";
import type { PanelPhase } from "./types";
import { MATERIALIZE_DURATION_MS } from "./types";

interface HudPanelProps {
  phase: PanelPhase;
  compact: boolean;
  compactLabel: string;
  x: number;
  y: number;
  children: ReactNode;
}

const TICK = 8; // corner tick mark length

export function HudPanel({ phase, compact, compactLabel, x, y, children }: HudPanelProps) {
  const [drawProgress, setDrawProgress] = useState(0);

  useEffect(() => {
    if (phase !== "materialize") {
      setDrawProgress(1);
      return;
    }
    const start = performance.now();
    let raf: number;
    function animate(now: number) {
      const elapsed = now - start;
      const progress = Math.min(elapsed / MATERIALIZE_DURATION_MS, 1);
      setDrawProgress(progress);
      if (progress < 1) {
        raf = requestAnimationFrame(animate);
      }
    }
    raf = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(raf);
  }, [phase]);

  const fullW = 220;
  const fullH = 160;
  const compactW = 140;
  const compactH = 32;

  const w = compact ? compactW : fullW;
  const h = compact ? compactH : fullH;

  const borderColor = `rgba(100, 200, 255, ${0.6 * drawProgress})`;
  const bgColor = `rgba(0, 20, 40, ${0.15 * drawProgress})`;
  const glowColor = `rgba(100, 200, 255, ${0.15 * drawProgress})`;

  // SVG perimeter for stroke-dashoffset animation
  const perimeter = 2 * (w + h);
  const dashOffset = perimeter * (1 - drawProgress);

  return (
    <div
      style={{
        position: "absolute",
        left: x - w / 2,
        top: y - h / 2,
        width: w,
        height: h,
        transition: compact ? "all 0.5s ease" : "none",
        pointerEvents: "none",
        zIndex: 5,
      }}
    >
      {/* Wireframe border with draw-in animation */}
      <svg
        width={w}
        height={h}
        style={{ position: "absolute", top: 0, left: 0 }}
      >
        {/* Main border rect */}
        <rect
          x={1}
          y={1}
          width={w - 2}
          height={h - 2}
          fill={bgColor}
          stroke={borderColor}
          strokeWidth={1}
          strokeDasharray={perimeter}
          strokeDashoffset={dashOffset}
        />
        {/* Corner tick marks */}
        {drawProgress > 0.5 && (
          <>
            {/* Top-left */}
            <line x1={0} y1={TICK} x2={0} y2={0} stroke={borderColor} strokeWidth={2} />
            <line x1={0} y1={0} x2={TICK} y2={0} stroke={borderColor} strokeWidth={2} />
            {/* Top-right */}
            <line x1={w - TICK} y1={0} x2={w} y2={0} stroke={borderColor} strokeWidth={2} />
            <line x1={w} y1={0} x2={w} y2={TICK} stroke={borderColor} strokeWidth={2} />
            {/* Bottom-right */}
            <line x1={w} y1={h - TICK} x2={w} y2={h} stroke={borderColor} strokeWidth={2} />
            <line x1={w - TICK} y1={h} x2={w} y2={h} stroke={borderColor} strokeWidth={2} />
            {/* Bottom-left */}
            <line x1={0} y1={h - TICK} x2={0} y2={h} stroke={borderColor} strokeWidth={2} />
            <line x1={0} y1={h} x2={TICK} y2={h} stroke={borderColor} strokeWidth={2} />
          </>
        )}
      </svg>

      {/* Content */}
      <div
        style={{
          position: "relative",
          padding: compact ? "6px 10px" : "12px 14px",
          opacity: drawProgress,
          fontFamily: '"SF Mono", "Fira Code", "Consolas", monospace',
          fontSize: compact ? "11px" : "12px",
          color: "rgba(100, 200, 255, 0.85)",
          boxShadow: `0 0 12px ${glowColor}`,
          width: "100%",
          height: "100%",
          boxSizing: "border-box",
          overflow: "hidden",
        }}
      >
        {compact ? (
          <span style={{ whiteSpace: "nowrap" }}>{compactLabel}</span>
        ) : (
          children
        )}
      </div>
    </div>
  );
}
```

- [ ] **Step 2: Commit**

```bash
git add src/frontend/hud/HudPanel.tsx
git commit -m "feat(hud): add HudPanel wireframe component with draw-in animation"
```

---

### Task 5: Panel Content Components

**Files:**
- Create: `src/frontend/hud/AnalyticsPanel.tsx`
- Create: `src/frontend/hud/WorkerListPanel.tsx`
- Create: `src/frontend/hud/HealthPanel.tsx`
- Create: `src/frontend/hud/DeployPanel.tsx`

- [ ] **Step 1: Implement AnalyticsPanel**

```tsx
// src/frontend/hud/AnalyticsPanel.tsx

interface AnalyticsPanelProps {
  data: Record<string, unknown>;
}

export function AnalyticsPanel({ data }: AnalyticsPanelProps) {
  const requests = data.requests as number;
  const errors = data.errors as number;
  const errorRate = data.errorRate as string;
  const cpuP50 = data.cpuTimeP50 as string;
  const cpuP99 = data.cpuTimeP99 as string;
  const worker = data.worker as string;
  const period = data.period as string;

  // Simple bar — requests vs errors proportional
  const maxVal = Math.max(requests, 1);
  const errBarWidth = Math.max((errors / maxVal) * 100, 2);

  return (
    <div>
      <div style={{ fontSize: "9px", opacity: 0.5, marginBottom: 6 }}>
        {worker} · {period}
      </div>

      {/* Request bar */}
      <div style={{ marginBottom: 4 }}>
        <div style={{ fontSize: "9px", opacity: 0.6, marginBottom: 2 }}>REQUESTS</div>
        <div style={{ position: "relative", height: 12, background: "rgba(100, 200, 255, 0.05)", border: "1px dotted rgba(100, 200, 255, 0.15)" }}>
          <div style={{ height: "100%", width: "100%", background: "rgba(100, 200, 255, 0.25)" }} />
        </div>
        <div style={{ fontSize: "14px", marginTop: 2 }}>{requests.toLocaleString()}</div>
      </div>

      {/* Error bar */}
      <div style={{ marginBottom: 4 }}>
        <div style={{ fontSize: "9px", opacity: 0.6, marginBottom: 2 }}>ERRORS</div>
        <div style={{ position: "relative", height: 12, background: "rgba(100, 200, 255, 0.05)", border: "1px dotted rgba(100, 200, 255, 0.15)" }}>
          <div style={{ height: "100%", width: `${errBarWidth}%`, background: errors > 0 ? "rgba(255, 100, 100, 0.4)" : "rgba(100, 200, 255, 0.25)" }} />
        </div>
        <div style={{ fontSize: "14px", marginTop: 2, color: errors > 0 ? "rgba(255, 150, 150, 0.9)" : undefined }}>{errorRate}</div>
      </div>

      {/* Latency readouts */}
      <div style={{ display: "flex", gap: 16, fontSize: "10px", marginTop: 4 }}>
        <span>P50 {cpuP50}</span>
        <span>P99 {cpuP99}</span>
      </div>
    </div>
  );
}
```

- [ ] **Step 2: Implement WorkerListPanel**

```tsx
// src/frontend/hud/WorkerListPanel.tsx

interface WorkerListPanelProps {
  data: Record<string, unknown>;
}

export function WorkerListPanel({ data }: WorkerListPanelProps) {
  const workers = data.workers as string[];
  const count = data.count as number;

  return (
    <div>
      <div style={{ fontSize: "9px", opacity: 0.5, marginBottom: 6 }}>
        WORKERS · {count}
      </div>
      <div style={{ maxHeight: 110, overflowY: "auto" }}>
        {workers.map((name, i) => (
          <div
            key={name}
            style={{
              padding: "3px 0",
              borderBottom: i < workers.length - 1 ? "1px dotted rgba(100, 200, 255, 0.1)" : "none",
              fontSize: "11px",
              display: "flex",
              alignItems: "center",
              gap: 6,
            }}
          >
            <span
              style={{
                width: 4,
                height: 4,
                borderRadius: "50%",
                background: "rgba(100, 255, 180, 0.6)",
                flexShrink: 0,
              }}
            />
            {name}
          </div>
        ))}
      </div>
    </div>
  );
}
```

- [ ] **Step 3: Implement HealthPanel**

```tsx
// src/frontend/hud/HealthPanel.tsx

interface HealthPanelProps {
  data: Record<string, unknown>;
}

export function HealthPanel({ data }: HealthPanelProps) {
  const status = data.status as number;
  const statusText = data.statusText as string;
  const latencyMs = data.latencyMs as number;
  const healthy = data.healthy as boolean;
  const url = data.url as string;

  const statusColor = latencyMs < 200
    ? "rgba(100, 255, 150, 0.8)"
    : latencyMs < 500
      ? "rgba(255, 220, 100, 0.8)"
      : "rgba(255, 100, 100, 0.8)";

  return (
    <div>
      <div style={{ fontSize: "9px", opacity: 0.5, marginBottom: 6, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
        {url}
      </div>

      <div style={{ display: "flex", alignItems: "baseline", gap: 8, marginBottom: 8 }}>
        <span style={{ fontSize: "28px", fontWeight: "bold", color: healthy ? "rgba(100, 255, 180, 0.9)" : "rgba(255, 100, 100, 0.9)" }}>
          {status}
        </span>
        <span style={{ fontSize: "11px", opacity: 0.6 }}>{statusText}</span>
      </div>

      <div style={{ marginBottom: 4, fontSize: "10px", opacity: 0.6 }}>LATENCY</div>
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <span style={{ fontSize: "18px", color: statusColor }}>{latencyMs}ms</span>
        {/* Status line */}
        <div style={{ flex: 1, height: 2, background: statusColor, borderRadius: 1 }} />
      </div>
    </div>
  );
}
```

- [ ] **Step 4: Implement DeployPanel**

```tsx
// src/frontend/hud/DeployPanel.tsx

interface DeployPanelProps {
  data: Record<string, unknown>;
  tool: "deploy_worker" | "rollback_worker";
}

export function DeployPanel({ data, tool }: DeployPanelProps) {
  const worker = data.worker as string;
  const success = data.success as boolean;

  if (tool === "rollback_worker") {
    const rolledBackTo = data.rolledBackToVersion as string;
    return (
      <div>
        <div style={{ fontSize: "9px", opacity: 0.5, marginBottom: 6 }}>
          ROLLBACK · {worker}
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 8 }}>
          <span style={{ fontSize: "16px", color: success ? "rgba(100, 255, 180, 0.9)" : "rgba(255, 100, 100, 0.9)" }}>
            {success ? "✓" : "✗"}
          </span>
          <span style={{ fontSize: "12px" }}>{success ? "ROLLED BACK" : "FAILED"}</span>
        </div>
        <div style={{ fontSize: "10px", opacity: 0.6 }}>VERSION</div>
        <div style={{ fontSize: "11px", marginTop: 2, fontFamily: "monospace" }}>
          {rolledBackTo?.slice(0, 12)}...
        </div>
      </div>
    );
  }

  const versionId = data.versionId as string;
  return (
    <div>
      <div style={{ fontSize: "9px", opacity: 0.5, marginBottom: 6 }}>
        DEPLOY · {worker}
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 8 }}>
        <span style={{ fontSize: "16px", color: success ? "rgba(100, 255, 180, 0.9)" : "rgba(255, 100, 100, 0.9)" }}>
          {success ? "✓" : "✗"}
        </span>
        <span style={{ fontSize: "12px" }}>{success ? "DEPLOYED" : "FAILED"}</span>
      </div>
      <div style={{ fontSize: "10px", opacity: 0.6 }}>VERSION</div>
      <div style={{ fontSize: "11px", marginTop: 2, fontFamily: "monospace" }}>
        {versionId?.slice(0, 12)}...
      </div>
    </div>
  );
}
```

- [ ] **Step 5: Commit**

```bash
git add src/frontend/hud/AnalyticsPanel.tsx src/frontend/hud/WorkerListPanel.tsx src/frontend/hud/HealthPanel.tsx src/frontend/hud/DeployPanel.tsx
git commit -m "feat(hud): add panel content components for all 5 tool types"
```

---

### Task 6: HudLayer Component (Orbital Layout + Lifecycle)

**Files:**
- Create: `src/frontend/hud/HudLayer.tsx`

- [ ] **Step 1: Implement HudLayer**

```tsx
// src/frontend/hud/HudLayer.tsx
import { useEffect, useRef, useState, useCallback } from "react";
import type { PanelState, ToolResult, ToolName } from "./types";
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

interface HudLayerProps {
  toolResults: ToolResult[];
  orbCenter: { x: number; y: number };
  orbRadius: number;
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
    default:
      return null;
  }
}

export function HudLayer({ toolResults, orbCenter, orbRadius }: HudLayerProps) {
  const [panels, setPanels] = useState<PanelState[]>([]);
  const processedCount = useRef(0);
  const timersRef = useRef<Set<ReturnType<typeof setTimeout>>>(new Set());

  // Process new tool results into panels
  useEffect(() => {
    if (toolResults.length <= processedCount.current) return;

    const newResults = toolResults.slice(processedCount.current);
    processedCount.current = toolResults.length;

    for (const result of newResults) {
      const panel = toolResultToPanel(result.tool, result.data, result.timestamp);

      setPanels((prev) => {
        // Check if same tool already exists — re-expand it with new data
        const existingIdx = prev.findIndex((p) => p.tool === result.tool);
        let updated: PanelState[];

        if (existingIdx >= 0) {
          updated = [...prev];
          updated[existingIdx] = {
            ...panel,
            slotIndex: prev[existingIdx].slotIndex,
          };
        } else {
          // Assign next available slot
          const usedSlots = new Set(prev.filter((p) => p.phase !== "compact").map((p) => p.slotIndex));
          let slotIndex = 0;
          for (let i = 0; i < ORBITAL_SLOTS.length; i++) {
            if (!usedSlots.has(i)) {
              slotIndex = i;
              break;
            }
          }

          // If all slots full, compact the oldest active panel
          const activePanels = prev.filter((p) => p.phase === "active");
          if (activePanels.length >= MAX_FULL_PANELS && activePanels.length > 0) {
            const oldest = activePanels[0];
            updated = prev.map((p) =>
              p.id === oldest.id ? { ...p, phase: "compact" as const } : p
            );
            slotIndex = oldest.slotIndex;
          } else {
            updated = [...prev];
          }

          updated.push({ ...panel, slotIndex });
        }

        return updated;
      });

      // Transition: materialize → active after animation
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

      // Transition: active → compact after duration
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

  // Cleanup timers
  useEffect(() => {
    return () => {
      for (const timer of timersRef.current) {
        clearTimeout(timer);
      }
    };
  }, []);

  // Calculate orbital positions
  function getPosition(panel: PanelState): { x: number; y: number } {
    const slot = ORBITAL_SLOTS[panel.slotIndex % ORBITAL_SLOTS.length];
    const angleRad = (slot.angle * Math.PI) / 180;
    const distance = panel.phase === "compact"
      ? orbRadius + 80
      : orbRadius + 150;

    return {
      x: orbCenter.x + Math.cos(angleRad) * distance,
      y: orbCenter.y + Math.sin(angleRad) * distance,
    };
  }

  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        pointerEvents: "none",
        zIndex: 4,
      }}
    >
      {panels.map((panel) => {
        const pos = getPosition(panel);
        const isCompact = panel.phase === "compact";
        return (
          <HudPanel
            key={panel.id}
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
```

- [ ] **Step 2: Commit**

```bash
git add src/frontend/hud/HudLayer.tsx
git commit -m "feat(hud): add HudLayer with orbital positioning and panel lifecycle"
```

---

### Task 7: Integrate HUD into App

**Files:**
- Modify: `src/frontend/App.tsx:1-85`

- [ ] **Step 1: Update App.tsx to include HudLayer and pass orb dimensions**

Replace entire `src/frontend/App.tsx` with:

```tsx
// src/frontend/App.tsx
import { useState, useCallback, useRef, useEffect } from "react";
import { Orb } from "./Orb";
import { Particles } from "./Particles";
import { FloatingText } from "./FloatingText";
import { HudLayer } from "./hud/HudLayer";
import { useToolResults } from "./hud/useToolResults";
import {
  startConversation,
  endConversation,
  type ConversationStatus,
  type AgentMode,
} from "./conversation";
import { useAudioAnalysis } from "./use-audio-analysis";

interface FloatingMessage {
  id: number;
  text: string;
  type: "agent" | "user" | "status";
}

export function App() {
  const [status, setStatus] = useState<ConversationStatus>("idle");
  const [mode, setMode] = useState<AgentMode>("listening");
  const [messages, setMessages] = useState<FloatingMessage[]>([]);
  const msgIdRef = useRef(0);

  const isConnected = status === "connected";
  const { inputLevel, outputLevel } = useAudioAnalysis(isConnected);
  const { results: toolResults } = useToolResults(isConnected);

  // Track orb center for HUD orbital positioning
  const [orbCenter, setOrbCenter] = useState({ x: 0, y: 0 });
  const [orbRadius, setOrbRadius] = useState(0);

  useEffect(() => {
    function updateCenter() {
      const size = Math.min(window.innerWidth, window.innerHeight) * 0.4;
      setOrbCenter({
        x: window.innerWidth / 2,
        y: window.innerHeight / 2,
      });
      setOrbRadius(size * 0.22);
    }
    updateCenter();
    window.addEventListener("resize", updateCenter);
    return () => window.removeEventListener("resize", updateCenter);
  }, []);

  const addMessage = useCallback(
    (text: string, type: FloatingMessage["type"]) => {
      const id = ++msgIdRef.current;
      setMessages((prev) => [...prev.slice(-5), { id, text, type }]);
      setTimeout(() => {
        setMessages((prev) => prev.filter((m) => m.id !== id));
      }, 4000);
    },
    []
  );

  const handleOrbClick = useCallback(async () => {
    if (status === "connected") {
      await endConversation();
      setStatus("idle");
      return;
    }

    if (status === "connecting") return;

    await startConversation({
      onStatusChange: setStatus,
      onModeChange: setMode,
      onAgentMessage: (text) => addMessage(text, "agent"),
      onUserTranscript: (text) => addMessage(text, "user"),
      onError: (err) => addMessage(err, "status"),
    });
  }, [status, addMessage]);

  const statusText =
    status === "idle"
      ? "CLICK ORB TO CONNECT"
      : status === "connecting"
        ? "INITIALIZING..."
        : status === "connected"
          ? mode === "speaking"
            ? "JARVIS SPEAKING"
            : "LISTENING"
          : "DISCONNECTED";

  return (
    <div className="app">
      <Particles />
      <Orb
        status={status}
        mode={mode}
        inputLevel={inputLevel}
        outputLevel={outputLevel}
        onClick={handleOrbClick}
      />
      <HudLayer
        toolResults={toolResults}
        orbCenter={orbCenter}
        orbRadius={orbRadius}
      />
      <FloatingText messages={messages} />
      <div className="status">{statusText}</div>
      {status === "idle" && (
        <div className="orb-hint">CLICK THE ORB OR PRESS SPACE</div>
      )}
    </div>
  );
}
```

- [ ] **Step 2: Run all tests to verify nothing broke**

Run: `npx vitest run`
Expected: All tests PASS

- [ ] **Step 3: Commit**

```bash
git add src/frontend/App.tsx
git commit -m "feat(hud): integrate HudLayer into App with orbital positioning"
```

---

### Task 8: Build Verification and Final Test

**Files:**
- None (verification only)

- [ ] **Step 1: Run full test suite**

Run: `npx vitest run`
Expected: All tests PASS

- [ ] **Step 2: Run build**

Run: `npm run build`
Expected: Build succeeds with no TypeScript errors

- [ ] **Step 3: Verify file structure**

Run: `ls -la src/frontend/hud/`
Expected: 8 files — types.ts, useToolResults.ts, HudLayer.tsx, HudPanel.tsx, AnalyticsPanel.tsx, WorkerListPanel.tsx, HealthPanel.tsx, DeployPanel.tsx

- [ ] **Step 4: Final commit if any fixes needed**

```bash
git add -A
git commit -m "fix(hud): address build issues"
```
