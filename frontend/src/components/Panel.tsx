import type { ReactNode } from "react";

export function Panel({
  title,
  hint,
  actions,
  children,
  className,
  labelledBy,
}: {
  title?: ReactNode;
  hint?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  labelledBy?: string;
}) {
  return (
    <section className={["panel", className].filter(Boolean).join(" ")} aria-labelledby={labelledBy}>
      {(title || actions || hint) && (
        <div className="panel-head">
          {title && <h2 id={labelledBy}>{title}</h2>}
          {hint && <span className="hint">{hint}</span>}
          {actions}
        </div>
      )}
      {children}
    </section>
  );
}
