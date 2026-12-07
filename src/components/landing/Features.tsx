import type { CSSProperties, ReactNode } from "react";
import "./features.css";
import { Reveal } from "./Reveal";
import { FeatureDeck } from "./FeatureDeck";
import { MatchPreview, ResumePreview } from "./FeatureVisuals";
import { FounderPreview } from "./FounderPreview";
import { EmailPreview } from "./EmailPreview";
import { OutreachPreview } from "./OutreachPreview";

/**
 * Features. Five full-width editorial compositions, each with its own identity:
 *  01 Resume Intelligence      Palette B (midnight + emerald)
 *  02 Startup Founder Discovery Palette A (royal + burnt orange on ink)
 *  03 Contextual Matching       Palette C on a soft-white sheet (cobalt + vermilion)
 *  04 Personalized Email Studio Palette C dark (charcoal + vermilion + cobalt)
 *  05 Outreach Management       Palette B + champagne
 */

type Feature = {
  id: string;
  n: string;
  name: string;
  title: string;
  body: string;
  points: string[];
  acc: string;
  visual: ReactNode;
};

const FEATURES: Feature[] = [
  {
    id: "resume", n: "01", name: "Resume Intelligence", acc: "#3fbf9e",
    title: "Your story, read the way a founder would read it.",
    body: "Upload your resume once. ReachForge reads your skills, experience and interests, and builds every match and email from them.",
    points: ["Strengths pulled out for you", "Experience framed for startups", "Interests you never listed"],
    visual: <ResumePreview />,
  },
  {
    id: "discovery", n: "02", name: "Startup Founder Discovery", acc: "#e0875a",
    title: "Meet the founders already near your world.",
    body: "Explore Indian startup founders ranked by how closely they match your background, each with a clear reason why.",
    points: ["Filter by sector and city", "Ranked by closeness to you", "A reason behind every match"],
    visual: <FounderPreview />,
  },
  {
    id: "matching", n: "03", name: "Contextual Matching", acc: "#2855d9",
    title: "Find the common ground before you write a word.",
    body: "See what you and a founder have in common, then get natural ways to start the conversation.",
    points: ["Shared interests, side by side", "The founder's professional themes", "Ready-to-use openers"],
    visual: <MatchPreview />,
  },
  {
    id: "studio", n: "04", name: "Personalized Email Studio", acc: "#f04432",
    title: "Drafts that sound like you, not a template.",
    body: "Get a personalised cold email, then edit it, change the tone and refine until it sounds like you.",
    points: ["Details woven in from the match", "Warmer, direct or concise", "Every line stays editable"],
    visual: <EmailPreview />,
  },
  {
    id: "outreach", n: "05", name: "Outreach Management", acc: "#e9d9b5",
    title: "Every conversation, kept in view.",
    body: "Track who you have contacted, who has replied and what needs a follow-up.",
    points: ["A status for every founder", "Follow-up reminders", "See what is working"],
    visual: <OutreachPreview />,
  },
];

export function Features() {
  return (
    <section id="features" className="rf-feats" aria-labelledby="rf-feats-title">
      <div className="rf-feats__head">
        <Reveal>
          <p className="rf-kicker"><span />Features</p>
          <h2 id="rf-feats-title" className="rf-feats__title">
            Five instruments for one{" "}
            <span className="rf-accent">
              confident
              <svg className="rf-swash" viewBox="0 0 300 14" fill="none" aria-hidden="true">
                <path d="M3 9.5C70 3 170 2.5 297 7.5" pathLength="1" />
              </svg>
            </span>{" "}
            introduction.
          </h2>
        </Reveal>
        <Reveal className="rf-feats__lede" style={{ transitionDelay: "0.12s" }}>
          <p>
            Everything ReachForge does is built around a single idea: a thoughtful message,
            sent to the right person, deserves a reply.
          </p>
        </Reveal>
      </div>

      <FeatureDeck tabs={FEATURES.map((f) => ({ id: f.id, n: f.n, name: f.name, acc: f.acc }))}>
        {FEATURES.map((f) => (
          <article
            key={f.id}
            id={`feature-${f.id}`}
            className={`rf-feat rf-feat--${f.id}`}
            style={{ "--acc": f.acc } as CSSProperties}
            aria-labelledby={`feat-${f.id}-title`}
          >
            <div className="rf-feat__bg" aria-hidden="true">
              <div className="rf-grain" />
            </div>
            <div className="rf-feat__inner">
              <div className="rf-feat__copy">
                <span className="rf-feat__num" aria-hidden="true">{f.n}<small>/05</small></span>
                <p className="rf-feat__label"><span />{f.name}</p>
                <h3 id={`feat-${f.id}-title`} className="rf-feat__title">{f.title}</h3>
                <p className="rf-feat__body">{f.body}</p>
                <ul className="rf-feat__points">
                  {f.points.map((p) => <li key={p}>{p}</li>)}
                </ul>
              </div>
              <div className="rf-feat__stage">{f.visual}</div>
            </div>
          </article>
        ))}
      </FeatureDeck>
    </section>
  );
}
