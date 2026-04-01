import { useState, useCallback, useRef, useEffect } from "react";
import { Orb } from "./Orb";
import { Particles } from "./Particles";
import { FloatingText } from "./FloatingText";
import { HudLayer } from "./hud/HudLayer";
import { useToolResults } from "./hud/useToolResults";
import { HudDebugPanel } from "./hud/HudDebugPanel";
import { ToolActivityFeed } from "./hud/ToolActivityFeed";
import { ToolResultFlash } from "./hud/ToolResultFlash";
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
  const [hudPanelCount, setHudPanelCount] = useState(0);
  const { results: toolResults, flashKey, streamStatus, hudStreamDiagnostics } =
    useToolResults(hudPanelCount);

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
      <HudDebugPanel snapshot={hudStreamDiagnostics} />
      <ToolResultFlash flashKey={flashKey} />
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
        streamStatus={streamStatus}
        onPanelsCount={setHudPanelCount}
      />
      <ToolActivityFeed events={toolResults} streamStatus={streamStatus} />
      <FloatingText messages={messages} />
      <div className="status">{statusText}</div>
      {status === "idle" && (
        <div className="orb-hint">CLICK THE ORB OR PRESS SPACE</div>
      )}
    </div>
  );
}
