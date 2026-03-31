import { useState, useCallback, useRef } from "react";
import { Orb } from "./Orb";
import { Particles } from "./Particles";
import { FloatingText } from "./FloatingText";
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
      <FloatingText messages={messages} />
      <div className="status">{statusText}</div>
      {status === "idle" && (
        <div className="orb-hint">CLICK THE ORB OR PRESS SPACE</div>
      )}
    </div>
  );
}
