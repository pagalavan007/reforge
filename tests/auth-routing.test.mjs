import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import test from "node:test";

test("sign-in returns to the authenticated dashboard and signup starts onboarding", () => {
  const root = fileURLToPath(new URL("..", import.meta.url));
  const routes = readFileSync(`${root}/src/components/auth/auth-routes.ts`, "utf8");
  assert.match(routes, /afterAuth:\s*"\/dashboard"/);
  assert.match(routes, /afterSignup:\s*"\/onboarding"/);
});

test("confirmation redirects reject protocol-relative and backslash-normalized external URLs", () => {
  const root = fileURLToPath(new URL("..", import.meta.url));
  const route = readFileSync(`${root}/src/app/auth/confirm/route.ts`, "utf8");
  assert.match(route, /rawNext\.startsWith\("\/"\)/);
  assert.match(route, /!rawNext\.startsWith\("\/\/"\)/);
  assert.match(route, /!rawNext\.includes\("\\\\"\)/);
  assert.match(route, /verifyOtp\(/);
});
