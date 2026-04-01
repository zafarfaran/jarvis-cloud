interface ToolResultFlashProps {
  flashKey: number;
}

/** Brief full-viewport pulse when a tool result arrives over the socket. */
export function ToolResultFlash({ flashKey }: ToolResultFlashProps) {
  if (flashKey === 0) return null;
  return <div key={flashKey} className="hud-tool-flash" aria-hidden />;
}
