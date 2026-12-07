"use client";

import { useEffect, useRef, type ReactNode } from "react";

/**
 * Wraps the How it works stages. Writes a single scroll-progress value (--p, 0 to 1)
 * onto the list so the central thread fills as the reader moves down the page.
 * One passive listener, throttled with requestAnimationFrame. Without JS or with
 * reduced motion the thread is simply shown complete.
 */
export function Journey({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLOListElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      el.style.setProperty("--p", "1");
      return;
    }
    let raf = 0;
    const update = () => {
      raf = 0;
      const r = el.getBoundingClientRect();
      const vh = window.innerHeight;
      const p = (vh * 0.88 - r.top) / Math.max(r.height - vh * 0.12, 1);
      el.style.setProperty("--p", Math.min(1, Math.max(0, p)).toFixed(4));
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);

  return (
    <ol ref={ref} className="rf-journey">
      {children}
    </ol>
  );
}
