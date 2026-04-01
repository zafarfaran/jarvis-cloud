interface FloatingMessage {
  id: number;
  text: string;
  type: "agent" | "user" | "status";
}

interface FloatingTextProps {
  messages: FloatingMessage[];
}

export function FloatingText({ messages }: FloatingTextProps) {
  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "flex-end",
        paddingBottom: "30%",
        pointerEvents: "none",
        zIndex: 3,
      }}
    >
      {messages.map((msg, i) => {
        const isAgent = msg.type === "agent";
        const isUser = msg.type === "user";
        const yOffset = (messages.length - 1 - i) * 50;

        return (
          <div
            key={msg.id}
            className="floating-text"
            style={{
              transform: `translateY(-${yOffset}px)`,
              color: isAgent
                ? "rgba(100, 220, 180, 0.9)"
                : isUser
                  ? "rgba(160, 200, 255, 0.6)"
                  : "rgba(255, 180, 100, 0.8)",
              fontSize: isAgent ? "16px" : isUser ? "13px" : "12px",
              fontStyle: isUser ? "italic" : "normal",
            }}
          >
            {isUser && ">> "}
            {msg.text}
          </div>
        );
      })}
    </div>
  );
}
