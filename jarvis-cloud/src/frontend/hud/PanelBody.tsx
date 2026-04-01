import type { ReactNode } from "react";

export function PanelError({ message }: { message: string }) {
  return (
    <div className="hud-panel-error">
      <span className="hud-panel-error__icon" aria-hidden>
        !
      </span>
      <span className="hud-panel-error__text">{message}</span>
    </div>
  );
}

export function PanelBody({ children }: { children: ReactNode }) {
  return <div className="hud-panel-body">{children}</div>;
}
