"use client";

import { useEffect, useRef, type ReactNode } from "react";
import s from "./navigation.module.css";

export function NavigationMenus({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container = ref.current;
    if (!container) return;
    function openMenus() {
      return container!.querySelectorAll<HTMLDetailsElement>("details[open]");
    }
    function dismiss(event: PointerEvent) {
      const target = event.target;
      if (!(target instanceof Node)) return;
      openMenus().forEach((menu) => {
        if (!menu.contains(target)) menu.open = false;
      });
    }
    const groups = container.querySelectorAll<HTMLElement>("." + s.group);
    const reopen = (event: Event) => {
      (event.currentTarget as HTMLElement).removeAttribute("data-closed");
    };
    for (const group of groups) {
      group.addEventListener("pointerenter", reopen);
      group.addEventListener("focusin", reopen);
    }
    function escape(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      for (const group of groups)
        if (group.matches(":hover,:focus-within")) {
          if (group.contains(document.activeElement))
            group.querySelector("a")?.focus();
          group.dataset.closed = "true";
        }
      openMenus().forEach((menu) => {
        if (menu.contains(document.activeElement)) {
          event.preventDefault();
          menu.querySelector("summary")?.focus();
        }
        menu.open = false;
      });
    }
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("keydown", escape);
    return () => {
      for (const group of groups) {
        group.removeEventListener("pointerenter", reopen);
        group.removeEventListener("focusin", reopen);
      }
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("keydown", escape);
    };
  }, []);

  return (
    <div ref={ref} className={s.menuBoundary}>
      {children}
    </div>
  );
}
