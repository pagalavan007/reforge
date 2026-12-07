"use client";

import { useEffect, useRef } from "react";

/* ==========================================================================
   ReachForge custom cursor
   --------------------------------------------------------------------------
   - Icy-blue dot (exact pointer position) + glowing ring (eased) + a short,
     3-dot trail. Fire red on important actions.
   - Zero React state: all motion is written straight to the DOM from one
     requestAnimationFrame loop, so hovering/moving never re-renders React.
   - The loop only runs while something is still moving, then goes idle.
   - Server and first client render output identical static markup (no
     hydration mismatch). Visibility is gated by CSS media queries and by a
     JS check, so touch devices never see or run it.
   - The overlay is pointer-events: none, so clicks, selection, links and
     form fields are never affected.

   Opt-in markup (all optional):
     data-cursor="fire"      -> fire-red accent (.btn-primary gets it for free)
     data-cursor="hover"     -> enlarge like an interactive element
     data-cursor="default"   -> never enlarge, even on a link/button
     data-magnetic           -> subtle magnetic pull on a prominent button
   ========================================================================== */

type CursorState = "default" | "hover" | "fire" | "text";

/* ---- Tuning knobs ------------------------------------------------------- */
const RING_EASE = 0.2; // 0-1 per 16.7ms frame, higher = snappier ring
const TRAIL_EASE = [0.13, 0.09, 0.06] as const; // slower = longer tail
const MAGNET_STRENGTH = 0.2; // fraction of pointer offset the button follows
const MAGNET_MAX = 6; // px, hard cap on how far a button can move
const MAGNET_EASE = 0.18;
const RING_PULL = 0.25; // how much the ring is drawn to a magnetic button centre
const SETTLE_EPSILON = 0.1; // px; within this we snap to target and go idle

/* ---- Media queries / selectors ----------------------------------------- */
const FINE_POINTER = "(hover: hover) and (pointer: fine)";
const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";

const INTERACTIVE =
  'a[href], button, summary, select, label[for], [role="button"], [role="link"], [role="tab"], [role="menuitem"], [role="switch"], [role="checkbox"], [role="radio"], [data-cursor], input:is([type="button"], [type="submit"], [type="reset"], [type="checkbox"], [type="radio"], [type="range"], [type="file"], [type="color"], [type="image"])';

const TEXT_FIELD =
  'textarea, [contenteditable]:not([contenteditable="false"]), input:not([type="button"], [type="submit"], [type="reset"], [type="checkbox"], [type="radio"], [type="range"], [type="file"], [type="color"], [type="image"], [type="hidden"])';

const FIRE = '.btn-primary, [data-cursor="fire"]';
const DISABLED = ':disabled, [aria-disabled="true"]';

interface Point {
  x: number;
  y: number;
}

interface MagnetState extends Point {
  /** Current translate target. 0,0 while releasing. */
  tx: number;
  ty: number;
}

export default function CustomCursor() {
  const rootRef = useRef<HTMLDivElement>(null);
  const dotRef = useRef<HTMLDivElement>(null);
  const ringRef = useRef<HTMLDivElement>(null);
  const trailRefs = useRef<Array<HTMLDivElement | null>>([]);

  useEffect(() => {
    const root = rootRef.current;
    const dot = dotRef.current;
    const ring = ringRef.current;
    if (!root || !dot || !ring) return;

    const html = document.documentElement;
    const fineMq = window.matchMedia(FINE_POINTER);
    const reducedMq = window.matchMedia(REDUCED_MOTION);

    let reduced = reducedMq.matches;
    let teardownActive: (() => void) | null = null;

    const applyMotionPreference = () => {
      root.dataset.motion = reduced ? "reduced" : "full";
    };
    applyMotionPreference();

    /* Attach all runtime listeners. Returns a teardown function. */
    const activate = (): (() => void) => {
      const trails = trailRefs.current.filter(
        (el): el is HTMLDivElement => el !== null,
      );

      const pointer: Point = { x: 0, y: 0 };
      const ringPos: Point = { x: 0, y: 0 };
      const trailPos: Point[] = trails.map(() => ({ x: 0, y: 0 }));
      const magnets = new Map<HTMLElement, MagnetState>();

      let activeMagnet: HTMLElement | null = null;
      let lastTarget: EventTarget | null = null;
      let state: CursorState = "default";
      let seen = false;
      let visible = false;
      let raf = 0;
      let lastFrame = 0;

      /* ---- State helpers ------------------------------------------------ */
      const setState = (next: CursorState) => {
        if (next === state) return;
        state = next;
        root.dataset.state = next;
      };

      const show = () => {
        if (visible) return;
        visible = true;
        root.dataset.visible = "true";
      };

      const releaseMagnets = () => {
        activeMagnet = null;
        magnets.forEach((m) => {
          m.tx = 0;
          m.ty = 0;
        });
        kick();
      };

      const hide = () => {
        if (visible) {
          visible = false;
          root.dataset.visible = "false";
        }
        lastTarget = null;
        setState("default");
        root.dataset.pressed = "false";
        releaseMagnets();
      };

      /* Decide cursor state + magnet from the element under the pointer. */
      const resolve = (target: EventTarget | null) => {
        const el = target instanceof Element ? target : null;
        let next: CursorState = "default";
        let magnet: HTMLElement | null = null;

        if (el) {
          if (el.closest(TEXT_FIELD)) {
            next = "text";
          } else {
            const flagged = el.closest<HTMLElement>("[data-cursor]");
            const host = flagged ?? el.closest<HTMLElement>(INTERACTIVE);
            if (host && !host.matches(DISABLED)) {
              const kind = flagged?.dataset.cursor;
              if (kind === "default") next = "default";
              else if (kind === "fire" || host.closest(FIRE)) next = "fire";
              else next = "hover";
            }
          }

          if (!reduced) {
            const candidate = el.closest<HTMLElement>("[data-magnetic]");
            if (candidate && !candidate.matches(DISABLED)) magnet = candidate;
          }
        }

        setState(next);

        if (magnet !== activeMagnet) {
          // Release the previous magnet, engage the new one.
          magnets.forEach((m) => {
            m.tx = 0;
            m.ty = 0;
          });
          activeMagnet = magnet;
          if (magnet && !magnets.has(magnet)) {
            magnets.set(magnet, { x: 0, y: 0, tx: 0, ty: 0 });
          }
        }
      };

      /* ---- Animation loop (runs only while something is moving) --------- */
      const tick = (now: number) => {
        raf = 0;
        const dt = Math.min(now - lastFrame || 16.7, 64);
        lastFrame = now;

        // Frame-rate independent easing; snaps instantly if reduced motion.
        const ease = (k: number) =>
          reduced ? 1 : 1 - Math.pow(1 - k, dt / 16.667);

        // Ring target, optionally drawn toward a magnetic button's centre.
        let ringTx = pointer.x;
        let ringTy = pointer.y;

        if (activeMagnet) {
          const m = magnets.get(activeMagnet);
          if (m) {
            const r = activeMagnet.getBoundingClientRect();
            // Untranslated centre: subtract the translate we applied.
            const cx = r.left + r.width / 2 - m.x;
            const cy = r.top + r.height / 2 - m.y;
            ringTx += (cx - pointer.x) * RING_PULL;
            ringTy += (cy - pointer.y) * RING_PULL;
            m.tx = clamp((pointer.x - cx) * MAGNET_STRENGTH, MAGNET_MAX);
            m.ty = clamp((pointer.y - cy) * MAGNET_STRENGTH, MAGNET_MAX);
          }
        }

        let settled = true;

        // Dot: always exactly on the real pointer.
        dot.style.transform = `translate3d(${pointer.x}px, ${pointer.y}px, 0)`;

        // Ring.
        const kRing = ease(RING_EASE);
        ringPos.x = approach(ringPos.x, ringTx, kRing);
        ringPos.y = approach(ringPos.y, ringTy, kRing);
        ring.style.transform = `translate3d(${ringPos.x}px, ${ringPos.y}px, 0)`;
        if (ringPos.x !== ringTx || ringPos.y !== ringTy) settled = false;

        // Trail (skipped entirely under reduced motion).
        if (!reduced) {
          for (let i = 0; i < trails.length; i++) {
            const p = trailPos[i];
            const k = ease(TRAIL_EASE[i] ?? 0.06);
            p.x = approach(p.x, pointer.x, k);
            p.y = approach(p.y, pointer.y, k);
            trails[i].style.transform = `translate3d(${p.x}px, ${p.y}px, 0)`;
            if (p.x !== pointer.x || p.y !== pointer.y) settled = false;
          }
        }

        // Magnetic buttons: translate via the individual `translate`
        // property so it never fights the button's own `transform` states.
        magnets.forEach((m, el) => {
          const k = ease(MAGNET_EASE);
          m.x = approach(m.x, m.tx, k);
          m.y = approach(m.y, m.ty, k);
          const done = m.x === m.tx && m.y === m.ty;
          // Only drop a magnet once it is released; an active magnet at rest
          // (pointer dead-centre) must stay tracked so it can re-engage.
          if (done && el !== activeMagnet && m.tx === 0 && m.ty === 0) {
            el.style.removeProperty("translate");
            magnets.delete(el);
          } else {
            el.style.translate = `${m.x.toFixed(2)}px ${m.y.toFixed(2)}px`;
            if (!done) settled = false;
          }
        });

        if (!settled) raf = requestAnimationFrame(tick);
      };

      function kick() {
        if (raf) return;
        lastFrame = performance.now();
        raf = requestAnimationFrame(tick);
      }

      /* ---- Event handlers ----------------------------------------------- */
      const onPointerMove = (e: PointerEvent) => {
        // Hybrid devices: touch input should never drive the cursor.
        if (e.pointerType === "touch") {
          hide();
          return;
        }

        pointer.x = e.clientX;
        pointer.y = e.clientY;

        if (!seen) {
          // First move: snap everything so nothing flies in from (0,0), and
          // only now hide the native cursor so it is never missing.
          seen = true;
          ringPos.x = pointer.x;
          ringPos.y = pointer.y;
          trailPos.forEach((p) => {
            p.x = pointer.x;
            p.y = pointer.y;
          });
          html.classList.add("rf-cursor-on");
        }

        show();

        if (e.target !== lastTarget) {
          lastTarget = e.target;
          resolve(e.target);
        }

        kick();
      };

      const onPointerDown = (e: PointerEvent) => {
        if (e.pointerType === "touch" || e.button !== 0) return;
        root.dataset.pressed = "true";
      };
      const onPointerUp = () => {
        root.dataset.pressed = "false";
      };

      const onLeave = () => hide();

      document.addEventListener("pointermove", onPointerMove, { passive: true });
      document.addEventListener("pointerdown", onPointerDown, { passive: true });
      window.addEventListener("pointerup", onPointerUp, { passive: true });
      window.addEventListener("pointercancel", onPointerUp, { passive: true });
      html.addEventListener("pointerleave", onLeave);

      return () => {
        document.removeEventListener("pointermove", onPointerMove);
        document.removeEventListener("pointerdown", onPointerDown);
        window.removeEventListener("pointerup", onPointerUp);
        window.removeEventListener("pointercancel", onPointerUp);
        html.removeEventListener("pointerleave", onLeave);

        if (raf) cancelAnimationFrame(raf);
        raf = 0;

        magnets.forEach((_, el) => el.style.removeProperty("translate"));
        magnets.clear();

        html.classList.remove("rf-cursor-on");
        root.dataset.visible = "false";
        root.dataset.state = "default";
        root.dataset.pressed = "false";
      };
    };

    /* Enable/disable when the primary pointer type changes (e.g. a tablet
       docking a mouse). Touch-first devices never activate at all. */
    const syncPointerSupport = () => {
      if (fineMq.matches) {
        if (!teardownActive) teardownActive = activate();
      } else if (teardownActive) {
        teardownActive();
        teardownActive = null;
      }
    };

    const onReducedChange = (e: MediaQueryListEvent) => {
      reduced = e.matches;
      applyMotionPreference();
      // Re-run activation so magnets/trail are cleanly reset.
      if (teardownActive) {
        teardownActive();
        teardownActive = null;
        syncPointerSupport();
      }
    };

    fineMq.addEventListener("change", syncPointerSupport);
    reducedMq.addEventListener("change", onReducedChange);
    syncPointerSupport();

    return () => {
      fineMq.removeEventListener("change", syncPointerSupport);
      reducedMq.removeEventListener("change", onReducedChange);
      teardownActive?.();
      teardownActive = null;
    };
  }, []);

  return (
    <div
      ref={rootRef}
      className="rf-cursor"
      aria-hidden="true"
      data-visible="false"
      data-state="default"
      data-pressed="false"
      data-motion="full"
    >
      {[0, 1, 2].map((i) => (
        <div
          key={i}
          ref={(el) => {
            trailRefs.current[i] = el;
          }}
          className="rf-cursor__node"
        >
          <span className={`rf-cursor__shape rf-cursor__trail rf-cursor__trail--${i + 1}`} />
        </div>
      ))}
      <div ref={ringRef} className="rf-cursor__node">
        <span className="rf-cursor__shape rf-cursor__ring" />
      </div>
      <div ref={dotRef} className="rf-cursor__node">
        <span className="rf-cursor__shape rf-cursor__dot" />
      </div>
    </div>
  );
}

/** Move `current` toward `target`; snap exactly once within SETTLE_EPSILON. */
function approach(current: number, target: number, k: number): number {
  const next = current + (target - current) * k;
  return Math.abs(target - next) < SETTLE_EPSILON ? target : next;
}

function clamp(value: number, max: number): number {
  return Math.max(-max, Math.min(max, value));
}
