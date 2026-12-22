import { useCallback, useLayoutEffect, useRef } from "react";

/**
 * Our dialogs open from state, not from a Radix Trigger, so Radix doesn't know
 * where focus came from. This remembers the element that had focus when the
 * dialog opened and puts focus back there when it closes (R-GEN-6).
 * The layout effect runs before Radix moves focus into the dialog.
 */
export function useReturnFocus(open: boolean) {
  const opener = useRef<HTMLElement | null>(null);
  useLayoutEffect(() => {
    if (open && document.activeElement instanceof HTMLElement && document.activeElement !== document.body) {
      opener.current = document.activeElement;
    }
  }, [open]);
  return useCallback((event: Event) => {
    const el = opener.current;
    opener.current = null;
    if (el?.isConnected) {
      event.preventDefault();
      el.focus();
    }
  }, []);
}
