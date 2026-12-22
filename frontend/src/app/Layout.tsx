import { Outlet, ScrollRestoration } from "react-router";
import { IconRail } from "./IconRail";

export function Layout() {
  return (
    <div className="shell">
      <IconRail />
      <Outlet />
      <ScrollRestoration />
    </div>
  );
}

export function NotFound() {
  return (
    <main className="content">
      <h1>Page not found</h1>
      <p className="muted">That page doesn't exist. Use the sections on the left.</p>
    </main>
  );
}
