import { useEffect, useState, type ReactNode } from "react";
import type { PanelPhase } from "./types";
import { MATERIALIZE_DURATION_MS } from "./types";
import { TOOL_META, toolMetaFor } from "./toolMeta";

interface HudPanelProps {
  tool: string;
  phase: PanelPhase;
  compact: boolean;
  compactLabel: string;
  x: number;
  y: number;
  children: ReactNode;
}

const TICK = 8;

export function HudPanel({
  tool,
  phase,
  compact,
  compactLabel,
  x,
  y,
  children,
}: HudPanelProps) {
  const [drawProgress, setDrawProgress] = useState(0);
  const meta = toolMetaFor(tool);
  const accentClass =
    tool in TOOL_META ? (`hud-accent--${tool}` as const) : "hud-accent--unknown";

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

  const fullW = 268;
  const fullH = 196;
  const compactW = 152;
  const compactH = 36;

  const w = compact ? compactW : fullW;
  const h = compact ? compactH : fullH;

  const borderColor = `rgba(100, 200, 255, ${0.65 * drawProgress})`;
  const bgColor = `rgba(6, 14, 28, ${0.55 * drawProgress})`;
  const glowColor = `rgba(100, 200, 255, ${0.2 * drawProgress})`;

  const perimeter = 2 * (w + h);
  const dashOffset = perimeter * (1 - drawProgress);

  const rootClass = [
    "hud-panel-root",
    accentClass,
    `hud-panel-root--${phase}`,
    compact ? "hud-panel-root--compact" : "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div
      className={rootClass}
      style={{
        position: "absolute",
        left: x - w / 2,
        top: y - h / 2,
        width: w,
        height: h,
        transition: compact ? "left 0.55s cubic-bezier(0.22, 1, 0.36, 1), top 0.55s cubic-bezier(0.22, 1, 0.36, 1), width 0.5s ease, height 0.5s ease" : "none",
        pointerEvents: "none",
        zIndex: 10,
      }}
    >
      <svg
        width={w}
        height={h}
        className="hud-panel-svg"
        style={{ position: "absolute", top: 0, left: 0 }}
      >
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
          className="hud-panel-rect"
        />
        {drawProgress > 0.5 && (
          <>
            <line x1={0} y1={TICK} x2={0} y2={0} stroke={borderColor} strokeWidth={2} />
            <line x1={0} y1={0} x2={TICK} y2={0} stroke={borderColor} strokeWidth={2} />
            <line x1={w - TICK} y1={0} x2={w} y2={0} stroke={borderColor} strokeWidth={2} />
            <line x1={w} y1={0} x2={w} y2={TICK} stroke={borderColor} strokeWidth={2} />
            <line x1={w} y1={h - TICK} x2={w} y2={h} stroke={borderColor} strokeWidth={2} />
            <line x1={w - TICK} y1={h} x2={w} y2={h} stroke={borderColor} strokeWidth={2} />
            <line x1={0} y1={h - TICK} x2={0} y2={h} stroke={borderColor} strokeWidth={2} />
            <line x1={0} y1={h} x2={TICK} y2={h} stroke={borderColor} strokeWidth={2} />
          </>
        )}
      </svg>

      <div
        className="hud-panel-inner"
        style={{
          position: "relative",
          padding: compact ? "8px 12px" : "10px 14px 12px",
          opacity: drawProgress,
          fontFamily: '"SF Mono", "Fira Code", "Consolas", monospace',
          fontSize: compact ? "11px" : "12px",
          color: "rgba(180, 210, 255, 0.92)",
          boxShadow: `0 0 20px ${glowColor}, inset 0 1px 0 rgba(255,255,255,0.04)`,
          width: "100%",
          height: "100%",
          boxSizing: "border-box",
          overflow: "hidden",
          backdropFilter: "blur(10px)",
        }}
      >
        {compact ? (
          <span className="hud-panel-compact-text">{compactLabel}</span>
        ) : (
          <>
            <header className="hud-panel-header">
              <span className="hud-panel-header-icon" aria-hidden>
                {meta.icon}
              </span>
              <div className="hud-panel-header-text">
                <span className="hud-panel-header-title">{meta.title}</span>
                <span className="hud-panel-header-pulse" />
              </div>
            </header>
            <div className="hud-panel-scroll">{children}</div>
          </>
        )}
      </div>
    </div>
  );
}
