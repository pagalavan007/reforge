import { ForgeButton } from "@/components/landing/ForgeButton";
import { NEW_OUTREACH_HREF } from "@/components/app-shell/nav-items";
import { RefreshControl } from "./RefreshControl";

type WelcomeHeaderProps = {
  /** First name from the saved profile (or signup metadata). Null falls back to a plain greeting. */
  firstName: string | null;
};

export function WelcomeHeader({ firstName }: WelcomeHeaderProps) {
  return (
    <header className="rf-dash__welcome">
      <div>
        <p className="rf-dash__eyebrow">Workspace · Overview</p>
        <h1 className="rf-dash__title">
          {firstName ? (
            <>
              Welcome back, <span className="rf-dash__name">{firstName}</span>.
            </>
          ) : (
            "Welcome back."
          )}
        </h1>
        <p className="rf-dash__lede">
          Every founder you find, every email you write and every reply you earn is gathered here. Start a new
          outreach whenever you are ready.
        </p>
      </div>
      <div className="rf-dash__welcome-cta">
        <ForgeButton href={NEW_OUTREACH_HREF} variant="primary" size="lg" icon="arrow">
          New Outreach
        </ForgeButton>
        <RefreshControl />
      </div>
    </header>
  );
}
