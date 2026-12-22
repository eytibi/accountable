import type { ReactNode } from "react";

export function EmptyState({ line, action }: { line: string; action?: ReactNode }) {
  return (
    <div className="empty">
      <p className="line">{line}</p>
      {action}
    </div>
  );
}
