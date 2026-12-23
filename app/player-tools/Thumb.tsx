"use client";
import Image from "next/image";
import { useState } from "react";
import { ShieldHalf } from "lucide-react";
import s from "./tools.module.css";
export function Thumb({ src }: { src?: string }) {
  const [broken, fail] = useState("");
  return (
    <span className={s.thumb} aria-hidden="true">
      {src && src !== broken ? (
        <Image
          alt=""
          unoptimized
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
