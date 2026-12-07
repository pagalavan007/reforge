"use client";

import { useCallback, useEffect, useState, type CSSProperties } from "react";
import Link from "next/link";
import { Logo } from "./Logo";
import { ForgeButton } from "./ForgeButton";
import { NAV_TRIAL, NAV_LINKS, NAV_SIGN_IN } from "./nav-links";

/**
 * Full-width navigation: brand left, links centre, actions right.
 * Transparent over the hero; gains a frosted backdrop + hairline once scrolled.
 */
export function Navbar() {
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);

  const close = useCallback(() => setOpen(false), []);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    const onResize = () => window.innerWidth >= 960 && setOpen(false);
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    window.addEventListener("resize", onResize);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", onResize);
    };
  }, [open]);

  return (
    <header
      className={`rf-nav${scrolled ? " is-scrolled" : ""}${open ? " is-open" : ""}`}
    >
      <nav className="rf-nav__bar" aria-label="Primary">
        <div className="rf-nav__brand">
          <Logo />
        </div>

        <ul className="rf-nav__links">
          {NAV_LINKS.map((link) => (
            <li key={link.href}>
              <Link href={link.href} className="rf-nav__link">
                {link.label}
              </Link>
            </li>
          ))}
        </ul>

        <div className="rf-nav__actions">
          <Link href={NAV_SIGN_IN.href} className="rf-nav__signin">
            {NAV_SIGN_IN.label}
          </Link>
          <ForgeButton href={NAV_TRIAL.href} variant="trial" icon="arrow" className="rf-nav__cta">
            {NAV_TRIAL.label}
          </ForgeButton>
          <button
            type="button"
            className="rf-nav__toggle"
            aria-label={open ? "Close menu" : "Open menu"}
            aria-expanded={open}
            aria-controls="rf-mobile-menu"
            onClick={() => setOpen((v) => !v)}
          >
            <span />
            <span />
          </button>
        </div>
      </nav>

      <div id="rf-mobile-menu" className="rf-mobile" inert={!open}>
        <ul className="rf-mobile__list">
          {NAV_LINKS.map((link, i) => (
            <li key={link.href} style={{ "--i": i } as CSSProperties}>
              <Link href={link.href} onClick={close} className="rf-mobile__link">
                <span className="rf-mobile__index">0{i + 1}</span>
                {link.label}
              </Link>
            </li>
          ))}
        </ul>
        <div className="rf-mobile__actions">
          <ForgeButton
            href={NAV_SIGN_IN.href}
            variant="secondary"
            size="lg"
            onClick={close}
          >
            {NAV_SIGN_IN.label}
          </ForgeButton>
          <ForgeButton href={NAV_TRIAL.href} variant="trial" size="lg" icon="arrow" onClick={close}>
            {NAV_TRIAL.label}
          </ForgeButton>
        </div>
      </div>
    </header>
  );
}
