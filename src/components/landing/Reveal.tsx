"use client";

import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";

type RevealProps = {
  children: ReactNode;
  className?: string;
  as?: "div" | "li";
  style?: CSSProperties;
  threshold?: number;
};

/**
 * Scroll-reveal wrapper. Server markup is fully visible (no hydration mismatch,
 * no content hidden without JS); once mounted it is "armed" and fades in when
 * it enters the viewport. Respects prefers-reduced-motion.
 */
export function Reveal({
  children,
  className = "",
  as: Tag = "div",
  style,
  threshold = 0.18,
}: RevealProps) {
  const ref = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce || !("IntersectionObserver" in window)) {
      el.classList.add("is-visible");
      return;
    }
    el.dataset.armed = "true";
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          el.classList.add("is-visible");
          io.disconnect();
        }
      },
      { threshold, rootMargin: "0px 0px -6% 0px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [threshold]);

  return (
    <Tag ref={ref as never} className={`rf-reveal ${className}`.trim()} style={style}>
      {children}
    </Tag>
  );
}
