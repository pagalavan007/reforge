import Link from "next/link";
import { Logo } from "./Logo";
import { CurrentYear } from "./CurrentYear";
import "./closing.css";

/** Only in-page destinations that exist today. */
const COLUMNS = [
  { title: "Product", accent: "#3fbf9e", links: [{ label: "How It Works", href: "#how-it-works" }, { label: "Features", href: "#features" }] },
  { title: "Explore", accent: "#86a3f7", links: [{ label: "Founder Discovery", href: "#feature-discovery" }, { label: "Email Studio", href: "#feature-studio" }] },
  { title: "Company", accent: "#e0875a", links: [{ label: "About", href: "#about" }, { label: "Contact", href: "#contact" }] },
  { title: "Account", accent: "#f04432", links: [{ label: "Sign In", href: "/login" }, { label: "Get Started", href: "/signup" }] },
];

export function Footer() {
  return (
    <footer id="contact" className="rf-footer" aria-labelledby="rf-footer-title">
      <div className="rf-footer__bg" aria-hidden="true">
        <div className="rf-grain" />
      </div>

      <div className="rf-footer__top">
        <div id="about" className="rf-footer__brand">
          <h2 id="rf-footer-title" className="rf-sr">ReachForge</h2>
          <Logo />
          <p>
            A platform helping students and professionals discover Indian startup founders and
            create personalized professional outreach.
          </p>
        </div>

        <nav className="rf-footer__nav" aria-label="Footer">
          {COLUMNS.map((col) => (
            <div key={col.title} id={col.title === "Account" ? "sign-in" : undefined} className="rf-footer__col" style={{ "--acc": col.accent } as React.CSSProperties}>
              <h3>{col.title}</h3>
              <ul>
                {col.links.map((l) => (
                  <li key={l.label}>
                    {l.href.startsWith("/") ? (
                      <Link href={l.href} className="rf-footer__link">{l.label}</Link>
                    ) : (
                      <a href={l.href} className="rf-footer__link">{l.label}</a>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>
      </div>

      <p className="rf-footer__mark" aria-hidden="true">ReachForge</p>

      <div className="rf-footer__base">
        <p>&copy; <CurrentYear /> ReachForge. All rights reserved.</p>
        <p className="rf-footer__tag">Cold strategy. Burning ambition.</p>
        <a href="#product" className="rf-footer__link rf-footer__top-link">Back to top</a>
      </div>
    </footer>
  );
}
