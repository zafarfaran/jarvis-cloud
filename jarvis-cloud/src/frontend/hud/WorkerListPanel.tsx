import { PanelError } from "./PanelBody";

interface WorkerListPanelProps {
  data: Record<string, unknown>;
}

export function WorkerListPanel({ data }: WorkerListPanelProps) {
  const err = data.error;
  if (typeof err === "string") {
    return <PanelError message={err} />;
  }

  const workers = (data.workers as string[] | undefined) ?? [];
  const count = (data.count as number | undefined) ?? workers.length;

  return (
    <div className="hud-workers">
      <div className="hud-workers__meta">
        <span className="hud-workers__count">{count}</span>
        <span className="hud-workers__label">scripts in account</span>
      </div>
      <ul className="hud-workers__list">
        {workers.length === 0 ? (
          <li className="hud-workers__empty">No workers returned</li>
        ) : (
          workers.map((name, i) => (
            <li
              key={`${name}-${i}`}
              className="hud-workers__row"
              style={{ animationDelay: `${80 + i * 55}ms` }}
            >
              <span className="hud-workers__dot" aria-hidden />
              <span className="hud-workers__name">{name}</span>
            </li>
          ))
        )}
      </ul>
    </div>
  );
}
