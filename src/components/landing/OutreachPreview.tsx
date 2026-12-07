"use client";

import { useState } from "react";

const STAGES = ["Drafted", "Sent", "Opened", "Replied", "Meeting"];

type Row = { name: string; co: string; stage: number; next: string };
const ROWS: Row[] = [
  { name: "Aarav Mehta", co: "Paysetu", stage: 4, next: "Call on Thursday, 4 pm" },
  { name: "Nisha Rao", co: "Carewell Labs", stage: 3, next: "Reply and share portfolio" },
  { name: "Kabir Sethi", co: "Khetbridge", stage: 2, next: "Follow up in 2 days" },
  { name: "Ishita Nair", co: "Loomline", stage: 1, next: "Follow up in 5 days" },
  { name: "Rohan Bedi", co: "Tessera", stage: 0, next: "Finish and send draft" },
];
const FILTERS = ["All", "Awaiting reply", "Replied"] as const;
const WEEK = [28, 44, 36, 72, 52, 90, 64];
const DAYS = ["M", "T", "W", "T", "F", "S", "S"];

export function OutreachPreview() {
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>("All");
  const rows = ROWS.filter((r) =>
    filter === "All" ? true : filter === "Replied" ? r.stage >= 3 : r.stage < 3,
  );

  return (
    <div className="fv fv-track" role="group" aria-label="Outreach tracking preview">
      <div className="fv-track__stats">
        <dl>
          <div><dt>Contacted</dt><dd>24</dd></div>
          <div><dt>Replied</dt><dd>9</dd></div>
          <div><dt>Conversations</dt><dd>4</dd></div>
        </dl>
        <div className="fv-week" aria-hidden="true">
          {WEEK.map((h, i) => (
            <span key={i} style={{ height: `${h}%`, "--i": i } as React.CSSProperties}><em>{DAYS[i]}</em></span>
          ))}
        </div>
      </div>

      <div className="fv-chips" role="group" aria-label="Filter outreach">
        {FILTERS.map((f) => (
          <button key={f} type="button" aria-pressed={filter === f} onClick={() => setFilter(f)}>{f}</button>
        ))}
      </div>

      <ul className="fv-rows" key={filter}>
        {rows.map((r) => (
          <li key={r.name}>
            <div className="fv-rows__who">
              <span>{r.name}</span>
              <small>{r.co}</small>
            </div>
            <div className="fv-steps" role="img" aria-label={`Status: ${STAGES[r.stage]}`}>
              {STAGES.map((s, i) => (
                <i key={s} className={i <= r.stage ? "on" : ""} data-now={i === r.stage ? "true" : undefined} />
              ))}
              <b>{STAGES[r.stage]}</b>
            </div>
            <p className="fv-rows__next">{r.next}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}
