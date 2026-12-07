/** Auth destinations. */
export const AUTH_ROUTES = {
  login: "/login",
  signup: "/signup",
  home: "/",
  /** Signed-in users land in their private workspace. */
  afterAuth: "/dashboard",
  /** Where the onboarding flow ends. The dashboard page itself is built in a later set. */
  dashboard: "/dashboard",
  /** Where a brand-new account goes first (also where a confirmed signup link lands). */
  afterSignup: "/onboarding",
  onboarding: "/onboarding",
  forgotPassword: "/forgot-password",
  resetPassword: "/reset-password",
  /** Email-link landing (route handler): signup confirmation and password recovery. */
  confirm: "/auth/confirm",
  /** Route handler that checks the recovery session and saves the new password. */
  recoverySession: "/auth/recovery",
} as const;
