import { Conversation } from "@elevenlabs/client";

export type ConversationStatus = "idle" | "connecting" | "connected" | "disconnected";
export type AgentMode = "listening" | "speaking";

export interface ConversationCallbacks {
  onStatusChange: (status: ConversationStatus) => void;
  onModeChange: (mode: AgentMode) => void;
  onAgentMessage: (text: string) => void;
  onUserTranscript: (text: string) => void;
  onError: (error: string) => void;
}

let activeConversation: Awaited<ReturnType<typeof Conversation.startSession>> | null = null;

export async function startConversation(
  callbacks: ConversationCallbacks
): Promise<void> {
  if (activeConversation) {
    await activeConversation.endSession();
    activeConversation = null;
  }

  callbacks.onStatusChange("connecting");

  const res = await fetch("/api/signed-url");
  if (!res.ok) {
    callbacks.onError("Failed to get signed URL");
    callbacks.onStatusChange("idle");
    return;
  }
  const { signed_url } = await res.json() as { signed_url: string };

  await navigator.mediaDevices.getUserMedia({ audio: true });

  activeConversation = await Conversation.startSession({
    signedUrl: signed_url,
    onConnect: () => {
      callbacks.onStatusChange("connected");
    },
    onDisconnect: () => {
      callbacks.onStatusChange("disconnected");
      activeConversation = null;
    },
    onMessage: (message: { source: string; message: string }) => {
      if (message.source === "ai") {
        callbacks.onAgentMessage(message.message);
      } else {
        callbacks.onUserTranscript(message.message);
      }
    },
    onError: (error: string) => {
      callbacks.onError(String(error));
    },
    onModeChange: (mode: { mode: string }) => {
      callbacks.onModeChange(mode.mode as AgentMode);
    },
  });
}

export async function endConversation(): Promise<void> {
  if (activeConversation) {
    await activeConversation.endSession();
    activeConversation = null;
  }
}

export function getConversation() {
  return activeConversation;
}
