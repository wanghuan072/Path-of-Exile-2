"use client";
import { useEffect, useId, useRef, type ReactNode } from "react";
import s from "./Preview.module.css";

export function Preview({
  name,
  children,
  info,
  className,
}: {
  name: string;
  children: ReactNode;
  info: ReactNode;
  className?: string;
}) {
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const button = trigger.current!,
      tip = panel.current!;
    const row = button;
    let timer: ReturnType<typeof setTimeout>;
    let pinned = false;
    function close() {
      clearTimeout(timer);
      pinned = false;
      if (tip.matches(":popover-open")) tip.hidePopover();
    }
    function show(pointer?: PointerEvent) {
      clearTimeout(timer);
      if (tip.matches(":popover-open")) return;
      tip.showPopover();
      const r = button.getBoundingClientRect(),
        w = tip.offsetWidth,
        h = tip.offsetHeight;
      const y = pointer?.clientY ?? r.top;
      const left =
        r.right + w + 16 < innerWidth
          ? r.right + 5
          : r.left > w + 16
            ? r.left - w - 5
            : (innerWidth - w) / 2;
      const top =
        innerWidth < 650
          ? (innerHeight - h) / 2
          : Math.max(10, Math.min(y - 34, innerHeight - h - 10));
      tip.style.left = left + "px";
      tip.style.top = top + "px";
    }
    function enter(e: PointerEvent) {
      if (e.pointerType !== "mouse" || pinned) return;
      clearTimeout(timer);
      if (e.currentTarget === row && !tip.matches(":popover-open"))
        timer = setTimeout(() => show(e), 140);
    }
    function leave() {
      clearTimeout(timer);
      if (!pinned)
        timer = setTimeout(() => {
          if (!tip.contains(document.activeElement)) close();
        }, 200);
    }
    function click() {
      if (pinned && tip.matches(":popover-open")) return close();
      pinned = true;
      show();
    }
    function focus() {
      if (button.matches(":focus-visible")) show();
    }
    function toggle() {
      const open = tip.matches(":popover-open");
      if (open) {
        window.addEventListener("resize", close, options);
        window.addEventListener("scroll", close, options);
      } else {
        window.removeEventListener("resize", close);
        window.removeEventListener("scroll", close);
      }
      button.setAttribute("aria-expanded", String(open));
      if (!open) pinned = false;
    }
    const controller = new AbortController();
    const options = { signal: controller.signal };
    for (const el of [row, tip]) {
      el.addEventListener("pointerenter", enter, options);
      el.addEventListener("pointerleave", leave, options);
    }
    tip.querySelector("button")?.addEventListener("click", close, options);
    tip.addEventListener("focusout", leave, options);
    button.addEventListener("click", click, options);
    button.addEventListener("focus", focus, options);
    button.addEventListener("blur", leave, options);
    tip.addEventListener("toggle", toggle, options);
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, []);
  return (
    <>
      <button
        type="button"
        ref={trigger}
        className={[s.trigger, className].join(" ")}
        aria-label={"Preview " + name}
        aria-controls={id}
        aria-expanded="false"
      >
        {children}
      </button>
      <span
        ref={panel}
        popover="auto"
        id={id}
        className={s.panel}
        role="region"
        aria-label={name}
      >
        <strong>
          {name}
          <button type="button" aria-label="Close preview">
            ×
          </button>
        </strong>
        <span className={s.content}>{info}</span>
      </span>
    </>
  );
}
