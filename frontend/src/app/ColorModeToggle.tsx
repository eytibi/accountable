import { Moon, Sun } from "lucide-react";
import { useColorMode } from "./colorMode";

/** Shows the mode it switches to, not the one the page is in (spec 2.4). */
export function ColorModeToggle() {
  const { mode, switchTo } = useColorMode();
  const other = mode === "dark" ? "light" : "dark";
  const Icon = other === "dark" ? Moon : Sun;
  const name = `Switch to ${other} mode`;
  return (
    <button type="button" title={name} aria-label={name} onClick={() => switchTo(other)}>
      <Icon size={20} strokeWidth={1.8} aria-hidden />
      <span aria-hidden>{other === "dark" ? "Dark" : "Light"}</span>
    </button>
  );
}
