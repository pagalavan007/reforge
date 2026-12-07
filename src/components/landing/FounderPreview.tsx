"use client";

import { useState } from "react";

type Founder = {
  id: string;
  name: string;
  company: string;
  sector: string;
  city: string;
  match: number;
  why: string[];
};

const FOUNDERS: Founder[] = [
  { id: "aarav", name: "Aarav Mehta", company: "Paysetu", sector: "Fintech", city: "Bengaluru", match: 92,
    why: ["Builds credit tools for small merchants, your internship focus", "Studied at IIT Madras, like you", "Hiring analysts at seed stage"] },
  { id: "nisha", name: "Nisha Rao", company: "Carewell Labs", sector: "HealthTech", city: "Hyderabad", match: 84,
    why: ["Data-led diagnostics, close to your analytics work", "Writes openly about early-career hiring", "Community of student contributors"] },
  { id: "kabir", name: "Kabir Sethi", company: "Khetbridge", sector: "AgriTech", city: "Pune", match: 77,
    why: ["Supply-chain pricing problems that suit your SQL skills", "Open-source minded, like your toolkit", "Early team still taking shape"] },
  { id: "ishita", name: "Ishita Nair", company: "Loomline", sector: "Fintech", city: "Kochi", match: 71,
    why: ["Embedded finance for textile cooperatives", "Shares your interest in financial inclusion", "Small, founder-led team"] },
];

const SECTORS = ["All", "Fintech", "HealthTech", "AgriTech"];

export function FounderPreview() {
  const [sector, setSector] = useState("All");
  const [picked, setPicked] = useState("aarav");

  const list = FOUNDERS.filter((f) => sector === "All" || f.sector === sector);
  const current = list.find((f) => f.id === picked) ?? list[0];

  return (
    <div className="fv fv-found" role="group" aria-label="Founder discovery preview">
      <div className="fv-found__top">
        <p className="fv-cap">Founders for Meera</p>
        <div className="fv-chips" role="group" aria-label="Filter by sector">
          {SECTORS.map((s) => (
            <button key={s} type="button" aria-pressed={sector === s} onClick={() => setSector(s)}>
              {s}
            </button>
          ))}
        </div>
      </div>

      <div className="fv-found__body">
        <ol className="fv-list">
          {list.map((f) => (
            <li key={f.id}>
              <button type="button" aria-pressed={current?.id === f.id} onClick={() => setPicked(f.id)}>
                <span className="fv-list__mono" aria-hidden="true">{f.name[0]}</span>
                <span className="fv-list__id">
                  <span className="fv-list__name">{f.name}</span>
                  <span className="fv-list__meta">{f.company} · {f.sector} · {f.city}</span>
                </span>
                <span className="fv-list__pct">{f.match}<small>%</small></span>
              </button>
            </li>
          ))}
        </ol>

        {current && (
          <aside className="fv-detail" aria-live="polite" key={current.id}>
            <p className="fv-cap">Why {current.name.split(" ")[0]}</p>
            <p className="fv-detail__co">{current.company}</p>
            <div className="fv-detail__bar" aria-hidden="true"><i style={{ width: `${current.match}%` }} /></div>
            <ul>{current.why.map((w) => <li key={w}>{w}</li>)}</ul>
          </aside>
        )}
      </div>
    </div>
  );
}
