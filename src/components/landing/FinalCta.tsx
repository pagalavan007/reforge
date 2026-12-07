import { ForgeButton } from "./ForgeButton";
import { Reveal } from "./Reveal";
import "./closing.css";

/**
 * Closing section. Bookends the hero: the same royal sky and burnt-orange horizon,
 * with Palette B (emerald, champagne) and Palette C (cobalt, vermilion) in the orbit
 * and buttons. Deliberately not a card: type, light and a slow orbit of connections.
 */
export function FinalCta() {
  return (
    <section id="get-started" className="rf-cta" aria-labelledby="rf-cta-title">
      <div className="rf-cta__bg" aria-hidden="true">
        <div className="rf-cta__royal" />
        <div className="rf-cta__orbit">
          <i /><i /><i />
        </div>
        <div className="rf-cta__horizon" />
        <div className="rf-grain" />
      </div>

      <Reveal className="rf-cta__inner">
        <p className="rf-eyebrow rf-cta__eyebrow">
          <span />
          Begin with your resume
          <span />
        </p>

        <h2 id="rf-cta-title" className="rf-cta__title">
          Your next <em>meaningful</em> connection starts{" "}
          <span className="rf-accent">
            here.
            <svg className="rf-swash" viewBox="0 0 300 14" fill="none" aria-hidden="true">
              <path d="M3 9.5C70 3 170 2.5 297 7.5" pathLength="1" />
            </svg>
          </span>
        </h2>

        <p className="rf-cta__lede">
          Discover startup founders, identify meaningful connections and create personalized
          outreach that opens doors to new opportunities.
        </p>

        <div className="rf-cta__actions">
          <ForgeButton href="/signup" size="lg" icon="arrow" magnetic>
            Get Started
          </ForgeButton>
          <ForgeButton href="#features" size="lg" variant="secondary" icon="down" magnetic>
            Explore the Platform
          </ForgeButton>
        </div>

        <ul className="rf-cta__steps">
          <li style={{ "--c": "#3fbf9e" } as React.CSSProperties}><b>01</b>Share your resume</li>
          <li style={{ "--c": "#86a3f7" } as React.CSSProperties}><b>02</b>Meet founders who fit</li>
          <li style={{ "--c": "#e0875a" } as React.CSSProperties}><b>03</b>Send emails that sound like you</li>
        </ul>
      </Reveal>
    </section>
  );
}
