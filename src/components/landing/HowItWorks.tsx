import type { CSSProperties, ReactNode } from "react";
import "./how-it-works.css";
import { ForgeButton } from "./ForgeButton";
import { Reveal } from "./Reveal";
import { Journey } from "./Journey";
import {
  ConnectionVisual,
  EmailVisual,
  FoundersVisual,
  ResumeVisual,
} from "./HowItWorksVisuals";

/**
 * "How it works" — a vertically connected journey with alternating layout.
 * Base identity: Palette B (midnight / emerald / champagne). The thread moves
 * through the palettes as the user does: B (emerald, champagne) -> C (cobalt)
 * -> A (burnt orange), echoing the warm hero as outreach is written.
 */

type Stage = {
  n: string;
  title: string;
  body: string;
  result: string;
  details: string[];
  tint: string; // light tint of the stage accent, safe for text on midnight
  next: string; // next stage tint (thread gradient)
  visual: ReactNode;
};

const EMERALD = "#3fbf9e"; // lightened Emerald (#087C62) for legible text/graphics
const CHAMPAGNE = "#e9d9b5";
const COBALT = "#86a3f7"; // lightened Cobalt (#2855D9)
const ORANGE = "#e0875a"; // lightened Burnt Orange (#B85C38)

const STAGES: Stage[] = [
  {
    n: "01",
    details: ["Add your resume in a single step", "Skills, experience and interests are identified", "Review your profile before moving on"],
    title: "Upload your resume",
    body: "Share your resume once. ReachForge reads your background, skills, experience and interests, so everything that follows starts from who you actually are.",
    result: "A clear profile of your strengths and interests",
    tint: EMERALD,
    next: CHAMPAGNE,
    visual: <ResumeVisual />,
  },
  {
    n: "02",
    details: ["Browse founders and companies across Indian startups", "Filter by sector, city and stage", "Every match comes with a reason"],
    title: "Discover startup founders",
    body: "Explore relevant Indian startup founders, matched to your background, interests and professional goals, with a clear reason each one is on your list.",
    result: "A shortlist of founders worth your time",
    tint: CHAMPAGNE,
    next: COBALT,
    visual: <FoundersVisual />,
  },
  {
    n: "03",
    details: ["Compare your background with the founder's", "Spot shared interests and professional overlap", "Choose the conversation openers you like"],
    title: "Understand the connection",
    body: "Before you write a word, look at the professional context, the shared interests and the possible conversation points that make an introduction feel natural.",
    result: "Context and talking points for every founder",
    tint: COBALT,
    next: ORANGE,
    visual: <ConnectionVisual />,
  },
  {
    n: "04",
    details: ["A personalised first draft is written for you", "Adjust the tone and length, or edit by hand", "Save versions and send when you are ready"],
    title: "Create personalized outreach",
    body: "Generate a personalised cold email, review it, and refine the tone and detail until it sounds like you. Then contact the founder with confidence.",
    result: "An email you are proud to send",
    tint: ORANGE,
    next: ORANGE,
    visual: <EmailVisual />,
  },
];

export function HowItWorks() {
  return (
    <section id="how-it-works" className="rf-how" aria-labelledby="rf-how-title">
      <div className="rf-how__bg" aria-hidden="true">
        <div className="rf-how__dots" />
        <div className="rf-how__sticky">
          <i className="rf-aur rf-aur--1" />
          <i className="rf-aur rf-aur--2" />
          <i className="rf-aur rf-aur--3" />
          <div className="rf-how__rings" />
        </div>
        <div className="rf-how__veil" />
        <div className="rf-grain" />
      </div>

      <Reveal className="rf-how__head">
        <div>
          <p className="rf-kicker">
            <span />
            How it works
          </p>
          <h2 id="rf-how-title" className="rf-how__title">
            From resume to{" "}
            <span className="rf-accent">
              reply,
              <svg className="rf-swash" viewBox="0 0 300 14" fill="none" aria-hidden="true">
                <path d="M3 9.5C70 3 170 2.5 297 7.5" pathLength="1" />
              </svg>
            </span>{" "}
            in four deliberate steps.
          </h2>
        </div>
        <p className="rf-how__intro">
          ReachForge turns your background into a shortlist of founders worth
          contacting, the context to approach them well, and an email that sounds
          like you. This is the path every new user follows.
        </p>
      </Reveal>

      <Reveal className="rf-how__strip-wrap">
        <ol className="rf-how__strip" aria-hidden="true">
          {STAGES.map((s) => (
            <li key={s.n} style={{ "--tint": s.tint } as CSSProperties}>
              <span>{s.n}</span>
              {s.title}
            </li>
          ))}
        </ol>
      </Reveal>

      <Journey>
        {STAGES.map((stage) => (
          <Reveal
            as="li"
            key={stage.n}
            className="rf-stage"
            threshold={0.2}
            style={
              {
                "--tint": stage.tint,
                "--tint-next": stage.next,
              } as CSSProperties
            }
          >
            <div className="rf-stage__rail" aria-hidden="true">
              <span className="rf-stage__node" />
            </div>

            <div className="rf-stage__text">
              <span className="rf-stage__num" aria-hidden="true">
                {stage.n}
              </span>
              <h3 className="rf-stage__title">
                <span className="rf-sr">Step {stage.n}: </span>
                {stage.title}
              </h3>
              <p className="rf-stage__body">{stage.body}</p>
              <ul className="rf-stage__details">
                {stage.details.map((d) => (
                  <li key={d}>{d}</li>
                ))}
              </ul>
              <p className="rf-stage__result">
                <svg viewBox="0 0 16 16" width="14" height="14" fill="none" aria-hidden="true">
                  <path d="M2.5 8h10m0 0L8.5 4m4 4-4 4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                {stage.result}
              </p>
            </div>

            <div className="rf-stage__vis">{stage.visual}</div>
          </Reveal>
        ))}
      </Journey>

      <Reveal className="rf-how__out">
        <p className="rf-kicker"><span />By the end</p>
        <ul>
          <li><b>01</b><h3>A clear profile</h3><p>Your strengths and interests, understood once and reused everywhere.</p></li>
          <li><b>02</b><h3>A founder shortlist</h3><p>Relevant people, each with the context to approach them well.</p></li>
          <li><b>03</b><h3>Emails ready to send</h3><p>Personal, specific drafts you have reviewed and made your own.</p></li>
        </ul>
      </Reveal>

      <Reveal className="rf-how__close">
        <span className="rf-how__close-line" aria-hidden="true" />
        <p>That is the path. Now look closer at each step.</p>
        <ForgeButton href="#features" size="lg" variant="secondary" icon="down">
          See the features
        </ForgeButton>
      </Reveal>
    </section>
  );
}
