import { useState } from "react";

export type ColorMode = "light" | "dark";

/** The inline script in index.html reads the same key, before the app loads. */
export const STORAGE_KEY = "accountable-color-mode";

function currentMode(): ColorMode {
  return document.documentElement.dataset.theme === "dark" ? "dark" : "light";
}

/** The mode the page is in, and a switch that changes it and remembers the choice (R-GEN-8). */
export function useColorMode() {
  const [mode, setMode] = useState(currentMode);

  function switchTo(next: ColorMode) {
    document.documentElement.dataset.theme = next;
    setMode(next);
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // The browser blocks storage: the mode still switches, but isn't remembered.
    }
  }

  return { mode, switchTo };
}
