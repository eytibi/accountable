import type { ReactNode } from "react";

export function PageHeader({
  title,
  above,
  sub,
  actions,
}: {
  title: ReactNode;
  above?: ReactNode;
  sub?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <header className="page-head">
      <div>
        {above && <div className="crumbs">{above}</div>}
        <h1>{title}</h1>
        {sub && <div className="sub">{sub}</div>}
      </div>
      {actions && <div className="actions">{actions}</div>}
    </header>
  );
}
