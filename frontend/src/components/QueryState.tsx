import type { ReactNode } from "react";
import { errorMessage } from "../api/client";
import { Button } from "./Button";

/** Loading and error states for a screen's data. */
export function QueryState({
  isPending,
  error,
  retry,
  children,
}: {
  isPending: boolean;
  error: unknown;
  retry: () => void;
  children: () => ReactNode;
}) {
  if (error) {
    return (
      <div className="panel empty" role="alert">
        <p className="line">{errorMessage(error)}</p>
        <Button onClick={retry}>Try again</Button>
      </div>
    );
  }
  if (isPending) {
    return (
      <div className="panel empty" aria-busy="true">
        <p className="muted">Loading…</p>
      </div>
    );
  }
  return <>{children()}</>;
}
