"use client";
import { createPortal } from "react-dom";
import { entryQuestions } from "./chat-starters";
import { ask, type Picked } from "./Loadout";
import { useState, useEffect, useId, useRef, type ReactNode } from "react";
import s from "./Preview.module.css";

export function Preview({
  name,
  gear,
  unique,
  intro,
  item,
  more,
  children,
  info,
  className,
}: {
  name: string;
  unique?: boolean;
  gear?: { base: string };
  intro: string;
  item?: Picked;
  more?: ReactNode;
  children: ReactNode;
  info: ReactNode;
  className?: string;
}) {
  const [opened, open] = useState(false);
  const [trades, setTrades] = useState<string[]>([]);
  useEffect(() => {
    if (!opened || item?.kind !== "currency") return;
    const c = new AbortController();
    fetch("/api/currency-history?id=" + encodeURIComponent(item.id), {
      signal: c.signal,
    })
      .then((r) => (r.ok ? r.json() : []))
      .then((rows) => {
        if (!c.signal.aborted) setTrades(rows);
      })
      .catch(() => {});
    return () => c.abort();
  }, [opened, item?.id, item?.kind]);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (!opened) return;
    const d = dialog.current!;
    d.showModal();
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [opened]);
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const button = trigger.current!,
      tip = panel.current!;
    const row = button;
    if (location.hash.startsWith("#inspect")) {
      const hash = location.hash.slice(9);
      if (
        (hash &&
          hash === encodeURIComponent(button.dataset.entry || "") &&
          document.querySelector(
            '[data-entry="' + CSS.escape(button.dataset.entry || "") + '"]',
          ) === button) ||
        (!hash && document.querySelector("main button[data-entry]") === button)
      ) {
        queueMicrotask(() => {
          if (button.isConnected) {
            history.replaceState(
              history.state,
              "",
              location.pathname + location.search,
            );
            button.scrollIntoView({ block: "center" });
            click();
          }
        });
      }
    }
    let timer: ReturnType<typeof setTimeout>;

    function close() {
      clearTimeout(timer);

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
      if (e.pointerType !== "mouse") return;
      clearTimeout(timer);
      if (e.currentTarget === row && !tip.matches(":popover-open"))
        timer = setTimeout(() => show(e), 140);
    }
    function leave() {
      clearTimeout(timer);

      timer = setTimeout(() => {
        if (!tip.contains(document.activeElement)) close();
      }, 200);
    }
    function click() {
      close();
      open(true);
    }
    function focus() {
      if (dialog.current) return;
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
    }
    const controller = new AbortController();
    const options = { signal: controller.signal };
    for (const el of [row, tip]) {
      el.addEventListener("pointerenter", enter, options);
      el.addEventListener("pointerleave", leave, options);
    }

    tip.addEventListener("focusout", leave, options);
    button.addEventListener("click", click, options);
    button.addEventListener("focus", focus, options);
    button.addEventListener("blur", leave, options);
    tip.addEventListener("toggle", toggle, options);
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [item?.id, name]);
  return (
    <>
      {opened &&
        createPortal(
          <dialog
            ref={dialog}
            className={s.modal}
            data-gear={gear ? "yes" : undefined}
            onClose={() => open(false)}
            onClick={(e) => {
              if (e.target === dialog.current) dialog.current.close();
            }}
            aria-label={name}
          >
            <div>
              <header>
                {gear ? (
                  <span>
                    {name}
                    <small>{gear.base}</small>
                  </span>
                ) : (
                  name
                )}
                <button
                  aria-label="Close details"
                  onClick={() => dialog.current?.close()}
                >
                  ×
                </button>
              </header>
              <div className={s.content}>
                <div className={s.image}>{children}</div>
                {!gear && info}
                {more}
                {trades.length > 0 && (
                  <div>
                    Exchange volumes · completed trades
                    {trades.map((line, i) => (
                      <p key={i}>{line}</p>
                    ))}
                  </div>
                )}
              </div>
              <footer>
                <button
                  type="button"
                  onClick={() => {
                    dialog.current?.close();
                    const starters = entryQuestions(
                      name,
                      item?.kind ?? "",
                      item?.type,
                      location.pathname,
                      unique,
                    );
                    ask(starters.questions[0], item, starters);
                  }}
                >
                  <span aria-hidden="true">✦</span> Ask AI
                </button>
              </footer>
            </div>
          </dialog>,
          document.body,
        )}
      <button
        type="button"
        ref={trigger}
        className={[s.trigger, className].join(" ")}
        data-entry={item?.id}
        aria-haspopup="dialog"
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
        <span className={s.intro}>{intro}</span>
      </span>
    </>
  );
}
