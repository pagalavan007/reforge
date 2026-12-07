import { ForgeButton } from "./ForgeButton";
import { HeroIndex } from "./HeroIndex";

/**
 * Typography-led, centred editorial hero spanning the full viewport width.
 * Colour identity: Palette A (ink, royal, burnt orange, champagne), with the
 * vermilion CTA from Palette C and a fade into Palette B at the bottom.
 */
export function Hero() {
  return (
    <section id="product" className="rf-hero" aria-labelledby="rf-hero-title">
      <div className="rf-hero__bg" aria-hidden="true">
        <div className="rf-hero__royal" />
        <div className="rf-hero__horizon" />
        <div className="rf-hero__fade" />
        <div className="rf-grain" />
      </div>

      <div className="rf-hero__main">
        <p className="rf-eyebrow">
          <span />
          Founder outreach for students &amp; professionals
          <span />
        </p>

        <h1 id="rf-hero-title" className="rf-title">
          <span className="rf-title__line">
            <span style={{ animationDelay: "0.12s" }}>Find the founders</span>
          </span>
          <span className="rf-title__line">
            <span style={{ animationDelay: "0.27s" }}>
              worth{" "}
              <span className="rf-accent">
                reaching.
                <svg className="rf-swash" viewBox="0 0 300 14" fill="none" aria-hidden="true">
                  <path d="M3 9.5C70 3 170 2.5 297 7.5" pathLength="1" />
                </svg>
              </span>
            </span>
          </span>
        </h1>

        <p className="rf-lede">
          ReachForge helps you discover relevant Indian startup founders, see the
          connections that lead to them, and write personalised cold emails that
          deserve a reply.
        </p>

        <div className="rf-hero__cta">
          <ForgeButton href="/signup" size="lg" icon="arrow">
            Get Started
          </ForgeButton>
          <ForgeButton href="#how-it-works" size="lg" variant="secondary" icon="down">
            Explore How It Works
          </ForgeButton>
        </div>
      </div>

      <HeroIndex />
    </section>
  );
}
