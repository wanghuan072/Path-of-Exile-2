"use client";
import { useState } from "react";
import { ShieldHalf } from "lucide-react";
import s from "./tools.module.css";
export function Thumb({ src }: { src?: string }) {
  const [broken, fail] = useState("");
  return (
    <span className={s.thumb} aria-hidden="true">
      {src && src !== broken ? (
        // Pre-sized catalogue thumbnails do not need a deployment-specific URL.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          loading="lazy"
          decoding="async"
          alt=""
          width={84}
          height={84}
          src={src}
          onError={() => fail(src)}
        />
      ) : (
        <ShieldHalf size={24} />
      )}
    </span>
  );
}
