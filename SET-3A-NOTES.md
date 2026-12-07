# ReachForge — Sets 3A + 3B (navbar, hero, How it works)
New in 3B (src/components/landing/): HowItWorks.tsx, HowItWorksVisuals.tsx, Reveal.tsx, how-it-works.css
Modified: landing.css (navbar fix, old bridge styles removed), index.ts, ../../app/page.tsx
Removed: SectionBridge.tsx (replaced by HowItWorks, same id="how-it-works")
Scaffold files in src/app/ exist only because the original archive had none; keep your own.
Test: npm install && npm run dev -> http://localhost:3000

# Set 3C (features) + How it works rework
New: Features.tsx, FeatureVisuals.tsx, FounderPreview.tsx, EmailPreview.tsx, OutreachPreview.tsx, features.css, Journey.tsx
Modified: HowItWorks.tsx, HowItWorksVisuals.tsx, how-it-works.css (scroll-filled thread, outlined numerals, lit visual planes), index.ts, app/page.tsx
No new dependencies. Navbar, hero, tokens and custom cursor untouched.

# Set 3D (final CTA + footer)
New: FinalCta.tsx, Footer.tsx, closing.css. ForgeButton gained an optional `magnetic` prop.
Edited on request: Features (shorter copy, readability), HowItWorks (step details + "By the end"), hero-to-How-it-works fade.
Anchors: #get-started = final CTA, #about = footer brand block, #contact = footer, #sign-in = footer Account column (placeholders until real pages exist).

# Set 3D follow-up
- Footer year moved to CurrentYear.tsx (cacheComponents forbids new Date() during render; this was the src/app/page.tsx error).
- Navbar: "Get started" removed; emerald "Free trial" button (ForgeButton variant="trial", NAV_TRIAL in nav-links.ts).
- Features now a snap-scrolling card deck (FeatureDeck.tsx) with prev/next arrows, numbered tabs and progress line.
- How it works: pinned drifting aurora, edge dot grid and rings (all CSS).

# Set 4A (authentication UI)
New routes: /login, /signup (src/app/login/page.tsx, src/app/signup/page.tsx)
New: src/components/auth/ — AuthShell, LoginForm, SignupForm, Field (Field + PasswordField), SubmitButton, useAuthForm, validation.ts, auth-client.ts, auth-routes.ts, auth.css, index.ts
Modified: landing/ForgeButton.tsx (Glyph exported), landing/nav-links.ts (Sign in -> /login, Free trial -> /signup), Hero.tsx + FinalCta.tsx (Get Started -> /signup), Footer.tsx (Account links -> /login, /signup)
No new dependencies. Reuses landing fonts, tokens, logo, buttons and keyframes. No `cursor` rules.
Auth is NOT connected: auth-client.ts never sends data and always returns { ok: false, reason: "not_configured" }; forms show that honestly.
To wire a provider: replace the two functions in auth-client.ts (keep signatures), widen AuthResult, handle success/redirect in the forms.
Forgot password points at "#forgot-password" (AUTH_ROUTES.forgotPassword) until that page exists.
Remove PLACEHOLDER_LATENCY_MS in auth-client.ts once a real request exists.

# Set 4A revision: full-bleed auth
Split layout removed. /login and /signup are one continuous hero scene (fixed royal sky, burnt-orange horizon, orbit arcs framing the centred form). AuthShell no longer renders an <aside>; signup keeps its three-step strip in the footer (>= 800px).

# Set 4B (Supabase auth)
New: src/lib/supabase/{env,client,server,proxy}.ts, src/proxy.ts (session refresh; Next 16 name for middleware), src/app/auth/confirm/route.ts (email-link landing), .env.local
Modified: components/auth/auth-client.ts (now real Supabase email+password), LoginForm.tsx, SignupForm.tsx (redirect on success, error/info notices), auth-routes.ts (afterAuth), auth.css (error notice tone), package.json (+@supabase/supabase-js, +@supabase/ssr)
Dashboard setup still needed: Authentication > URL Configuration (Site URL + redirect URLs) and the Confirm signup email template (see chat). Run `npm install` after copying.
"Remember me" is collected but not used: Supabase sessions persist via cookie.
afterAuth is "/" until a dashboard route exists.

# Set 4C (authentication polish)
- Login: removed the "Remember me" checkbox (and the unused `remember` field in auth-client.ts SignInInput, the .rf-check CSS). Session handling untouched: Supabase cookies + proxy refresh.
- /auth/confirm: invalid/expired/used links now redirect to /login?status=confirmation_link_invalid; rate-limit/network/server trouble redirects to ?status=confirmation_failed. No Supabase error text is forwarded.
- New: components/auth/confirmation-status.ts (fixed codes + messages), components/auth/ConfirmationNotice.tsx (reads ?status= in a Suspense boundary so /login stays prerendered; unknown values are ignored; links back to /signup).
- Unchanged: signUp duplicate-email message, email confirmation setting, afterAuth redirect, env vars, landing page.

# Set 4C + 4D (auth completion)
- Remember me: checkbox restored on /login (default unchecked). Session stays in Supabase's cookies; only their lifetime changes. lib/supabase/session-lifetime.ts (rule), cookies-browser.ts (browser cookie adapter), client.ts/server.ts/proxy.ts apply it. Choice kept in the non-sensitive `rf-remember` cookie. On = 30-day rolling persistent cookies; off = browser-session cookies. Missing cookie = persistent (existing sessions unaffected).
- Email confirmation errors: /auth/confirm redirects to /login?status=... (unchanged) and now also handles recovery links (see below).
- /forgot-password (ForgotPasswordForm): generic success, 60s resend cooldown, rate limits folded into the generic answer.
- /reset-password (ResetPasswordForm): checks recovery session via GET /auth/recovery, saves via POST /auth/recovery (route.ts), then signs out globally. Recovery proof = httpOnly `rf-recovery` cookie set by /auth/confirm + live Supabase user match.
- /auth/confirm also accepts `?code=` (PKCE fallback if an email template still uses {{ .ConfirmationURL }}).
