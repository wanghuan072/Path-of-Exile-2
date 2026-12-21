"use client";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import s from "./guides.module.css";

export function Checklist({
  slug,
  children,
}: {
  slug: string;
  children: ReactNode;
}) {
  const root = useRef<HTMLDivElement>(null);
  const key = "exile.guide.v1." + slug;
  const [progress, setProgress] = useState({ done: 0, total: 0, saved: true });
  const update = useCallback(
    (restore = false) => {
      const boxes = Array.from(
        root.current!.querySelectorAll<HTMLInputElement>("input[data-check]"),
      );
      let saved = true;
      try {
        if (restore) {
          const values = JSON.parse(localStorage.getItem(key) ?? "[]");
          if (Array.isArray(values))
            for (const box of boxes) box.checked = values.includes(box.value);
        } else
          localStorage.setItem(
            key,
            JSON.stringify(
              boxes.filter((box) => box.checked).map((box) => box.value),
            ),
          );
      } catch {
        saved = false;
      }
      setProgress({
        done: boxes.filter((box) => box.checked).length,
        total: boxes.length,
        saved,
      });
    },
    [key],
  );
  useEffect(() => {
    const frame = requestAnimationFrame(() => update(true));
    return () => cancelAnimationFrame(frame);
  }, [update]);
  return (
    <div ref={root} onChange={() => update()}>
      <div className={s.progress}>
        <span aria-live="polite">
          {progress.done} / {progress.total} checked
        </span>
        <progress
          aria-label="Guide progress"
          max={progress.total || 1}
          value={progress.done}
        />
        <small>
          {progress.saved ? "Saved in this browser" : "Session only"}
        </small>
        <button
          disabled={!progress.done}
          onClick={() => {
            if (
              window.confirm("Clear this guide’s checklist for this browser?")
            ) {
              root
                .current!.querySelectorAll<HTMLInputElement>(
                  "input[data-check]",
                )
                .forEach((x) => (x.checked = false));
              update();
            }
          }}
        >
          Reset
        </button>
      </div>
      {children}
    </div>
  );
}
