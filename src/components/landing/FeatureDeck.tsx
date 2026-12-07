"use client";

import { Children, useCallback, useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";

type Tab = { id: string; n: string; name: string; acc: string };

/**
 * Horizontal deck of feature cards with previous / next controls, numbered tabs and
 * native scroll-snap (touch swipe and trackpad work as usual). Cards stay server
 * rendered; this wrapper only tracks which card is in front and scrolls to one.
 */
export function FeatureDeck({ tabs, children }: { tabs: Tab[]; children: ReactNode }) {
  const trackRef = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);
  const cards = Children.toArray(children);

  const cardEls = () => Array.from(trackRef.current?.children ?? []) as HTMLElement[];

  const goTo = useCallback((i: number) => {
    const track = trackRef.current;
    const el = cardEls()[i];
    if (!track || !el) return;
    const pad = parseFloat(getComputedStyle(track).paddingLeft) || 0;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    track.scrollTo({ left: el.offsetLeft - pad, behavior: reduce ? "auto" : "smooth" });
  }, []);

  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;
    let raf = 0;
    const update = () => {
      raf = 0;
      const pad = parseFloat(getComputedStyle(track).paddingLeft) || 0;
      const x = track.scrollLeft + pad;
      let best = 0;
      let dist = Infinity;
      cardEls().forEach((el, i) => {
        const d = Math.abs(el.offsetLeft - x);
        if (d < dist) { dist = d; best = i; }
      });
      setActive(best);
    };
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(update); };
    track.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      track.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);

  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.target !== e.currentTarget) return; // never hijack arrows inside a preview
    if (e.key === "ArrowRight") { e.preventDefault(); goTo(Math.min(active + 1, cards.length - 1)); }
    if (e.key === "ArrowLeft") { e.preventDefault(); goTo(Math.max(active - 1, 0)); }
  };

  const last = cards.length - 1;

  return (
    <div className="rf-deck">
      <div className="rf-deck__bar">
        <div className="rf-deck__tabs" role="group" aria-label="Choose a feature">
          {tabs.map((t, i) => (
            <button
              key={t.id}
              type="button"
              className="rf-deck__tab"
              aria-pressed={active === i}
              aria-label={`${t.n} ${t.name}`}
              style={{ "--acc": t.acc } as CSSProperties}
              onClick={() => goTo(i)}
            >
              <span>{t.n}</span>
              <em>{t.name}</em>
            </button>
          ))}
        </div>

        <div className="rf-deck__arrows">
          <button type="button" className="rf-deck__arrow" aria-label="Previous feature" disabled={active === 0} onClick={() => goTo(active - 1)}>
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" aria-hidden="true"><path d="M20 12H4m0 0 6-6m-6 6 6 6" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
          </button>
          <button type="button" className="rf-deck__arrow" aria-label="Next feature" disabled={active === last} onClick={() => goTo(active + 1)}>
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" aria-hidden="true"><path d="M4 12h16m0 0-6-6m6 6-6 6" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
          </button>
        </div>
      </div>

      <div
        ref={trackRef}
        className="rf-deck__track"
        role="region"
        aria-roledescription="carousel"
        aria-label="Features"
        tabIndex={0}
        onKeyDown={onKey}
      >
        {cards.map((c, i) => (
          <div key={i} className="rf-deck__slide" role="group" aria-roledescription="slide" aria-label={`${i + 1} of ${cards.length}`}>
            {c}
          </div>
        ))}
      </div>

      <div className="rf-deck__progress" aria-hidden="true">
        <i style={{ transform: `scaleX(${(active + 1) / cards.length})` }} />
      </div>
    </div>
  );
}
