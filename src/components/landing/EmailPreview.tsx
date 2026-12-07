"use client";

import { useState } from "react";

type Seg = string | { hl: string };
type Tone = { id: string; label: string; paras: Seg[][] };

const TONES: Tone[] = [
  { id: "warm", label: "Warmer", paras: [
    ["Hi Aarav,"],
    ["I read ", { hl: "your essay on UPI adoption" }, " last week and haven't stopped thinking about the point on merchants who never get a first loan. It's close to what I worked on at my fintech internship, where I built a repayment model for 1,800 small merchants."],
    ["I'm also an ", { hl: "IIT Madras" }, " student, so I'd love to hear how you approach this at Paysetu."],
    [{ hl: "Would you be open to a 15-minute call" }, " in the next couple of weeks?"],
    ["Warmly,", "\nMeera"],
  ] },
  { id: "direct", label: "Direct", paras: [
    ["Hi Aarav,"],
    ["Your essay on ", { hl: "UPI adoption" }, " matches my work: I built a repayment model for 1,800 small merchants during my fintech internship, and I'm studying at ", { hl: "IIT Madras" }, "."],
    ["I'd like to help Paysetu with merchant analytics. ", { hl: "Can we speak for 15 minutes" }, " this month?"],
    ["Thanks,", "\nMeera"],
  ] },
  { id: "short", label: "Concise", paras: [
    ["Hi Aarav,"],
    ["Loved your ", { hl: "UPI adoption" }, " essay. I built a merchant repayment model at my internship and I'm at ", { hl: "IIT Madras" }, " too."],
    [{ hl: "Open to a quick 15-minute chat?" }],
    ["Meera"],
  ] },
];

const NOTES = ["Names his essay", "Uses your shared college", "One clear, small ask"];

const text = (p: Seg[]) => p.map((s) => (typeof s === "string" ? s : s.hl)).join("");

export function EmailPreview() {
  const [tone, setTone] = useState("warm");
  const current = TONES.find((t) => t.id === tone) ?? TONES[0];
  const words = current.paras.map(text).join(" ").split(/\s+/).filter(Boolean).length;

  return (
    <div className="fv fv-mail" role="group" aria-label="Email studio preview">
      <div className="fv-mail__bar">
        <p className="fv-cap">Draft for Aarav Mehta</p>
        <div className="fv-chips" role="group" aria-label="Choose a tone">
          {TONES.map((t) => (
            <button key={t.id} type="button" aria-pressed={tone === t.id} onClick={() => setTone(t.id)}>
              {t.label}
            </button>
          ))}
        </div>
      </div>

      <div className="fv-mail__grid">
        <div className="fv-sheet">
          <p className="fv-sheet__meta"><span>To</span> Aarav Mehta</p>
          <p className="fv-sheet__subject">Your essay on UPI and small merchants</p>
          <div className="fv-sheet__body" key={tone} aria-live="polite">
            {current.paras.map((p, i) => (
              <p key={i}>
                {p.map((s, j) =>
                  typeof s === "string" ? (
                    s.startsWith("\n") ? <span key={j}><br />{s.slice(1)}</span> : s
                  ) : (
                    <mark key={j}>{s.hl}</mark>
                  ),
                )}
              </p>
            ))}
          </div>
          <p className="fv-sheet__foot">
            <span>{words} words</span>
            <span>Edit any line · Regenerate · Save version</span>
          </p>
        </div>

        <ul className="fv-notes" aria-label="What this draft does">
          {NOTES.map((n) => <li key={n}>{n}</li>)}
        </ul>
      </div>
    </div>
  );
}
