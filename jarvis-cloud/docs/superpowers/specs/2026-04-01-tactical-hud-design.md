# JARVIS Tactical HUD - Design Spec

## Overview

Add an interactive tactical HUD to the JARVIS UI that renders data panels around the orb when tool calls return results. Panels materialize with wireframe draw-in animations, show full data for ~8 seconds, then shrink to compact mini versions showing key metrics. Panels orbit the orb in a circular arrangement.

## Data Flow

```
ElevenLabs conversation
  → agent calls tool (webhook POST /api/tool/{name})
  → Durable Object executes tool, stores result
  → Durable Object broadcasts result via WebSocket to browser
  → HUD layer renders appropriate panel
```

Today the browser never sees tool results — only the ElevenLabs agent consumes them via webhook responses. The key infrastructure change is adding a WebSocket connection from browser → Durable Object that pushes tool results in real-time.

## Panel Lifecycle

1. **Materialize** — wireframe border draws in (stroke-dashoffset animation), then data fills. ~500ms.
2. **Active** — full-size panel orbiting the orb. Stays ~8s or until a new panel needs the slot.
3. **Compact** — shrinks to mini version showing one key metric. Persists until session ends or replaced by same tool type.
4. **Re-expand** — if same tool fires again, mini panel re-expands with updated data.

## Panel Types

| Tool | Full Panel | Mini Version |
|------|-----------|--------------|
| get_analytics | Bar chart (requests), error rate %, P50/P99 readouts | "1.2k req · 2.3% err" |
| list_workers | Scrollable list: name + last modified | "4 workers" |
| health_check | Status code + latency + colored status line (green/yellow/red) | "200 · 34ms" |
| deploy_worker | Version ID + animated deploy progress indicator | "deployed ✓" |
| rollback_worker | Before→after version IDs | "rolled back ✓" |

## Visual Style: Tactical/Wireframe

- **Borders**: 1px cyan lines (`rgba(100, 200, 255, 0.6)`), corner tick marks (not rounded corners)
- **Background**: near-transparent (`rgba(0, 20, 40, 0.15)`)
- **Text**: monospace, existing font stack (SF Mono, Fira Code, Consolas)
- **Charts**: dotted grid lines, thin cyan bars/lines
- **Glow**: faint cyan `box-shadow`, subtle, no heavy blur
- **Draw-in animation**: CSS `stroke-dashoffset` on SVG borders or canvas line drawing

## Orbital Layout

- Panels positioned at fixed angles around the orb center (top-right, right, bottom-right, bottom-left, left, top-left)
- Max 4 full-size panels visible simultaneously
- When a 5th panel arrives, the oldest auto-compacts
- Mini panels cluster closer to the orb at tighter angles
- All positions computed relative to orb center, responsive to viewport resize

## New Frontend Components

### `HudLayer.tsx`
Container component rendered between particles and floating text. Manages:
- Array of active panel states (tool name, data, lifecycle phase, orbital slot)
- Orbital position calculations relative to orb center
- Panel lifecycle transitions (materialize → active → compact)
- Max panel limits and auto-compacting logic

### `HudPanel.tsx`
Individual panel wrapper handling:
- Wireframe border with draw-in animation (SVG rect with stroke-dashoffset)
- Corner tick marks
- Expand/compact transitions with size interpolation
- Orbital positioning via absolute positioning + transform

### `AnalyticsPanel.tsx`
Renders `get_analytics` results:
- Bar chart for request counts (canvas or SVG bars on dotted grid)
- Error rate as percentage with colored indicator
- CPU P50/P99 as numerical readouts
- Compact: "1.2k req · 2.3% err"

### `WorkerListPanel.tsx`
Renders `list_workers` results:
- List of worker names with last-modified dates
- Scrollable if >4 workers
- Compact: "{n} workers"

### `HealthPanel.tsx`
Renders `health_check` results:
- HTTP status code (large)
- Latency in ms
- Colored status line: green (<200ms), yellow (<500ms), red (>=500ms)
- Compact: "200 · 34ms"

### `DeployPanel.tsx`
Renders `deploy_worker` and `rollback_worker` results:
- Deploy: version ID, success/fail status, animated progress during deploy
- Rollback: previous version → rolled-back version
- Compact: "deployed ✓" or "rolled back ✓"

### `useToolResults.ts`
React hook that:
- Opens WebSocket to `/api/tool-stream` on mount
- Parses incoming messages as `{ tool: string, data: object, timestamp: number }`
- Maintains ordered list of tool results
- Exposes `toolResults` array and connection status
- Reconnects on disconnect

## Backend Changes

### `index.ts` — New Route
- `GET /api/tool-stream` — WebSocket upgrade, proxied to Durable Object's `handleWebSocket()`

### `jarvis-brain.ts` — WebSocket Support
- `handleWebSocket(request)` — accepts WebSocket upgrade, stores connection in a Set
- When `handleToolCall()` completes, broadcast `{ tool, data, timestamp }` JSON to all connected WebSocket clients
- Clean up closed connections on error/close events

### No Changes To
- Existing tool implementations (cloudflare-api.ts)
- ElevenLabs conversation flow
- Orb, Particles, FloatingText components
- Existing styles

## Responsive Behavior

- Panel sizes scale with viewport (percentage-based or clamped)
- On small viewports (<768px), panels render below the orb in a stack instead of orbital
- Orb remains centered; panels never overlap the orb

## Error Handling

- WebSocket disconnect: show reconnecting indicator, auto-retry with backoff
- Malformed tool result: skip rendering, log to console
- Panel rendering error: individual panel catches error, shows "data unavailable" in panel frame
