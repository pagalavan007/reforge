"use client";

import { useCallback, useEffect, useState, useSyncExternalStore, type MouseEvent, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { AUTH_ROUTES } from "@/components/auth/auth-routes";
import { landingFontClassName } from "@/components/landing/fonts";
import { LogoMark } from "@/components/landing/Logo";
import { createClient } from "@/lib/supabase/client";
import { APP_NAV_ITEMS, NEW_OUTREACH_HREF } from "./nav-items";
import { NavIcon } from "./NavIcon";
import "@/components/landing/landing.css";
import "./app-shell.css";

export type AppShellUser = {
  name: string;
  email: string;
  initials: string;
};

type AppShellProps = {
  user: AppShellUser;
  children: ReactNode;
};

const COLLAPSE_STORAGE_KEY = "rf_sidebar_collapsed";
const COLLAPSE_EVENT = "rf-sidebar-collapse-change";

function subscribeCollapsed(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener(COLLAPSE_EVENT, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(COLLAPSE_EVENT, callback);
  };
}

function getCollapsedSnapshot(): boolean {
  try {
    const saved = window.localStorage.getItem(COLLAPSE_STORAGE_KEY);
    return saved === null ? true : saved === "1";
  } catch {
    return true;
  }
}

function getCollapsedServerSnapshot(): boolean {
  return true;
}

export function AppShell({ user, children }: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const collapsed = useSyncExternalStore(subscribeCollapsed, getCollapsedSnapshot, getCollapsedServerSnapshot);
  const [drawerPathname, setDrawerPathname] = useState<string | null>(null);
  const [signingOut, setSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState<string | null>(null);

  // Tying the drawer open state to the pathname it was opened on automatically closes it on back/forward navigation.
  const mobileOpen = drawerPathname === pathname;

  const toggleCollapsed = useCallback(() => {
    const next = !getCollapsedSnapshot();
    try {
      window.localStorage.setItem(COLLAPSE_STORAGE_KEY, next ? "1" : "0");
    } catch {
      /* storage unavailable */
    }
    window.dispatchEvent(new Event(COLLAPSE_EVENT));
  }, []);

  const expandFromEmptyRail = useCallback((event: MouseEvent<HTMLElement>) => {
    if (!collapsed || (event.target as HTMLElement).closest("a, button, [data-tooltip]")) return;
    try {
      window.localStorage.setItem(COLLAPSE_STORAGE_KEY, "0");
    } catch {
      /* storage unavailable */
    }
    window.dispatchEvent(new Event(COLLAPSE_EVENT));
  }, [collapsed]);

  const collapseFromWorkspace = useCallback(() => {
    if (collapsed) return;
    try {
      window.localStorage.setItem(COLLAPSE_STORAGE_KEY, "1");
    } catch {
      /* storage unavailable */
    }
    window.dispatchEvent(new Event(COLLAPSE_EVENT));
  }, [collapsed]);

  const closeMobile = useCallback(() => setDrawerPathname(null), []);
  const toggleMobile = useCallback(() => {
    setDrawerPathname((current) => (current === pathname ? null : pathname));
  }, [pathname]);

  // Prevent background scroll and support Escape/resize while the mobile drawer is open.
  useEffect(() => {
    if (!mobileOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setDrawerPathname(null);
    };
    const onResize = () => {
      if (window.innerWidth >= 960) setDrawerPathname(null);
    };

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("resize", onResize);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("resize", onResize);
    };
  }, [mobileOpen]);

  const handleLogout = async () => {
    if (signingOut) return;
    setSigningOut(true);
    setSignOutError(null);
    try {
      const { error } = await createClient().auth.signOut();
      if (error) {
        setSignOutError("Could not sign out right now. Please try again.");
        setSigningOut(false);
        return;
      }
      router.push(AUTH_ROUTES.login);
      router.refresh();
    } catch {
      setSignOutError("Could not reach the server to sign out. Please try again.");
      setSigningOut(false);
    }
  };

  const isRouteActive = (href: string) => pathname === href || pathname.startsWith(`${href}/`);
  const accountSummary = user.email ? `${user.name} (${user.email})` : user.name;

  return (
    <div className={`rf-landing rf-app ${landingFontClassName}${collapsed ? " is-collapsed" : ""}`}>
      <div className="rf-app__bg" aria-hidden="true">
        <div className="rf-app__glow" />
        <div className="rf-grain" />
      </div>

      {/* Mobile top bar */}
      <header className="rf-app-topbar">
        <Link href="/dashboard" className="rf-logo" aria-label="ReachForge dashboard">
          <LogoMark size={24} />
          <span className="rf-logo__word">ReachForge</span>
        </Link>
        <button
          type="button"
          className="rf-app-topbar__trigger"
          aria-label={mobileOpen ? "Close navigation menu" : "Open navigation menu"}
          aria-expanded={mobileOpen}
          aria-controls="rf-app-drawer"
          onClick={toggleMobile}
        >
          <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true">
            <path d="M3 5.5h14M3 10h14M3 14.5h14" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
          </svg>
        </button>
      </header>

      {/* Mobile backdrop */}
      {mobileOpen && <div className="rf-app-scrim" aria-hidden="true" onClick={closeMobile} />}

      <aside
        id="rf-app-drawer"
        className={`rf-sidebar${collapsed ? " is-collapsed" : ""}${mobileOpen ? " is-mobile-open" : ""}`}
        aria-label="Primary application navigation"
        onClick={expandFromEmptyRail}
      >
        <div className="rf-sidebar__head">
          <Link href="/dashboard" className="rf-sidebar__brand" aria-label="ReachForge dashboard" onClick={closeMobile}>
            <LogoMark size={24} />
            <span className="rf-sidebar__wordmark">ReachForge</span>
          </Link>

          <button
            type="button"
            className="rf-sidebar__collapse"
            onClick={toggleCollapsed}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            aria-expanded={!collapsed}
            title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            <svg width="18" height="18" viewBox="0 0 20 20" fill="none" aria-hidden="true">
              {collapsed ? (
                <path d="M8 5l5 5-5 5M4 4v12" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
              ) : (
                <path d="M12 5 7 10l5 5M16 4v12" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
              )}
            </svg>
          </button>

          <button
            type="button"
            className="rf-sidebar__mobile-close"
            onClick={closeMobile}
            aria-label="Close navigation menu"
          >
            <svg width="18" height="18" viewBox="0 0 20 20" fill="none" aria-hidden="true">
              <path d="m5 5 10 10M15 5 5 15" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
            </svg>
          </button>
        </div>

        <div className="rf-sidebar__action">
          <Link
            href={NEW_OUTREACH_HREF}
            className="rf-sidebar__cta"
            onClick={closeMobile}
            aria-label="New Outreach"
            title={collapsed ? "New Outreach" : undefined}
            data-tooltip="New Outreach"
          >
            <svg width="17" height="17" viewBox="0 0 20 20" fill="none" aria-hidden="true">
              <path d="M10 4v12M4 10h12" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" />
            </svg>
            <span className="rf-sidebar__cta-label">New Outreach</span>
          </Link>
        </div>

        <nav className="rf-sidebar__nav" aria-label="Workspace">
          <ul className="rf-sidebar__list">
            {APP_NAV_ITEMS.map((item) => {
              const active = isRouteActive(item.href);
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    className={`rf-sidebar__link${active ? " is-active" : ""}`}
                    aria-current={active ? "page" : undefined}
                    aria-label={item.label}
                    title={collapsed ? item.label : undefined}
                    data-tooltip={item.label}
                    onClick={closeMobile}
                  >
                    <NavIcon id={item.id} />
                    <span className="rf-sidebar__link-label">{item.label}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>

        <div className="rf-sidebar__foot">
          <div className="rf-sidebar__account" title={collapsed ? accountSummary : undefined} data-tooltip={accountSummary}>
            <span className="rf-sidebar__avatar" aria-hidden="true">
              {user.initials}
            </span>
            <div className="rf-sidebar__identity">
              <p className="rf-sidebar__name">{user.name}</p>
              {user.email && <p className="rf-sidebar__email">{user.email}</p>}
            </div>
          </div>

          {signOutError && (
            <p className="rf-sidebar__error" role="alert">
              {signOutError}
            </p>
          )}

          <button
            type="button"
            className="rf-sidebar__logout"
            onClick={() => void handleLogout()}
            disabled={signingOut}
            aria-label={signingOut ? "Signing out" : "Log out"}
            title={collapsed ? "Log out" : undefined}
            data-tooltip={signingOut ? "Signing out…" : "Log out"}
          >
            <svg width="18" height="18" viewBox="0 0 20 20" fill="none" aria-hidden="true">
              <path
                d="M12.5 4.25h2.25a1.5 1.5 0 0 1 1.5 1.5v8.5a1.5 1.5 0 0 1-1.5 1.5H12.5M8.75 13.75 12.5 10 8.75 6.25M12.25 10H3.75"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            <span className="rf-sidebar__logout-label">{signingOut ? "Signing out…" : "Log out"}</span>
          </button>
        </div>
      </aside>

      <div className="rf-app__stage" onClick={collapseFromWorkspace}>
        <main className="rf-app__main">{children}</main>
      </div>
    </div>
  );
}
