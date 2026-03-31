import { useRef, useEffect, useCallback } from "react";
import type { ConversationStatus, AgentMode } from "./conversation";

interface OrbProps {
  status: ConversationStatus;
  mode: AgentMode;
  inputLevel: number;
  outputLevel: number;
  onClick: () => void;
}

const COLORS = {
  idle: { r: 0.2, g: 0.4, b: 0.9 },
  connecting: { r: 0.9, g: 0.6, b: 0.1 },
  listening: { r: 0.2, g: 0.5, b: 1.0 },
  speaking: { r: 0.1, g: 0.8, b: 0.6 },
  error: { r: 0.9, g: 0.2, b: 0.2 },
};

export function Orb({ status, mode, inputLevel, outputLevel, onClick }: OrbProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const animRef = useRef<number>(0);
  const timeRef = useRef(0);

  const getTargetColor = useCallback(() => {
    if (status === "idle" || status === "disconnected") return COLORS.idle;
    if (status === "connecting") return COLORS.connecting;
    if (mode === "speaking") return COLORS.speaking;
    return COLORS.listening;
  }, [status, mode]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d")!;

    let currentColor = { ...COLORS.idle };
    const size = Math.min(window.innerWidth, window.innerHeight) * 0.4;
    canvas.width = size * 2;
    canvas.height = size * 2;
    canvas.style.width = `${size}px`;
    canvas.style.height = `${size}px`;

    function lerp(a: number, b: number, t: number) {
      return a + (b - a) * t;
    }

    function draw() {
      timeRef.current += 0.016;
      const t = timeRef.current;
      const w = canvas!.width;
      const h = canvas!.height;
      const cx = w / 2;
      const cy = h / 2;

      ctx.clearRect(0, 0, w, h);

      const target = getTargetColor();
      currentColor.r = lerp(currentColor.r, target.r, 0.05);
      currentColor.g = lerp(currentColor.g, target.g, 0.05);
      currentColor.b = lerp(currentColor.b, target.b, 0.05);

      const audioLevel = Math.max(inputLevel, outputLevel);
      const baseRadius = w * 0.22;
      const audioBoost = audioLevel * w * 0.08;
      const breathe = Math.sin(t * 1.5) * w * 0.01;
      const radius = baseRadius + audioBoost + breathe;

      // Outer glow layers
      for (let i = 5; i >= 1; i--) {
        const glowRadius = radius + i * w * 0.03;
        const alpha = 0.03 * (1 + audioLevel * 2) / i;
        const gradient = ctx.createRadialGradient(cx, cy, 0, cx, cy, glowRadius);
        gradient.addColorStop(0, `rgba(${Math.round(currentColor.r * 255)}, ${Math.round(currentColor.g * 255)}, ${Math.round(currentColor.b * 255)}, ${alpha})`);
        gradient.addColorStop(1, "rgba(0, 0, 0, 0)");
        ctx.beginPath();
        ctx.arc(cx, cy, glowRadius, 0, Math.PI * 2);
        ctx.fillStyle = gradient;
        ctx.fill();
      }

      // Main orb body
      const orbGradient = ctx.createRadialGradient(
        cx - radius * 0.3, cy - radius * 0.3, 0,
        cx, cy, radius
      );
      orbGradient.addColorStop(0, `rgba(${Math.round(currentColor.r * 300)}, ${Math.round(currentColor.g * 300)}, ${Math.round(currentColor.b * 300)}, 0.9)`);
      orbGradient.addColorStop(0.5, `rgba(${Math.round(currentColor.r * 200)}, ${Math.round(currentColor.g * 200)}, ${Math.round(currentColor.b * 200)}, 0.7)`);
      orbGradient.addColorStop(1, `rgba(${Math.round(currentColor.r * 80)}, ${Math.round(currentColor.g * 80)}, ${Math.round(currentColor.b * 80)}, 0.4)`);

      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.fillStyle = orbGradient;
      ctx.fill();

      // Animated ring ripples when connected
      if (status === "connected") {
        const ringCount = 3;
        for (let i = 0; i < ringCount; i++) {
          const phase = (t * 0.8 + (i * Math.PI * 2) / ringCount) % (Math.PI * 2);
          const ringProgress = phase / (Math.PI * 2);
          const ringRadius = radius + ringProgress * w * 0.12;
          const ringAlpha = (1 - ringProgress) * 0.15 * (1 + audioLevel);

          ctx.beginPath();
          ctx.arc(cx, cy, ringRadius, 0, Math.PI * 2);
          ctx.strokeStyle = `rgba(${Math.round(currentColor.r * 255)}, ${Math.round(currentColor.g * 255)}, ${Math.round(currentColor.b * 255)}, ${ringAlpha})`;
          ctx.lineWidth = 1.5;
          ctx.stroke();
        }
      }

      // Inner highlight
      const hlGradient = ctx.createRadialGradient(
        cx - radius * 0.2, cy - radius * 0.2, 0,
        cx, cy, radius * 0.6
      );
      hlGradient.addColorStop(0, "rgba(255, 255, 255, 0.15)");
      hlGradient.addColorStop(1, "rgba(255, 255, 255, 0)");
      ctx.beginPath();
      ctx.arc(cx, cy, radius * 0.6, 0, Math.PI * 2);
      ctx.fillStyle = hlGradient;
      ctx.fill();

      animRef.current = requestAnimationFrame(draw);
    }

    animRef.current = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(animRef.current);
  }, [status, mode, inputLevel, outputLevel, getTargetColor]);

  // Handle spacebar
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.code === "Space" && e.target === document.body) {
        e.preventDefault();
        onClick();
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClick]);

  return (
    <canvas
      ref={canvasRef}
      onClick={onClick}
      style={{ cursor: "pointer", zIndex: 2 }}
    />
  );
}
