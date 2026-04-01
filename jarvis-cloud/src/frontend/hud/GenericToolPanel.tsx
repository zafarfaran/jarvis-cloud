import { PanelError } from "./PanelBody";

export function GenericToolPanel({ data }: { data: Record<string, unknown> }) {
  if (typeof data.error === "string") {
    return <PanelError message={data.error} />;
  }
  let text: string;
  try {
    text = JSON.stringify(data, null, 2);
  } catch {
    text = String(data);
  }
  return (
    <pre className="hud-generic-pre" role="region" aria-label="Tool result">
      {text}
    </pre>
  );
}
