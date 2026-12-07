/** Static (server-rendered) product previews for features 01 and 03. Sample content only. */

export function ResumePreview() {
  return (
    <div className="fv fv-resume" aria-hidden="true">
      <div className="fv-paper">
        <h4 className="fv-paper__name">Meera Krishnan</h4>
        <p className="fv-paper__role">B.Tech Computer Science · IIT Madras · Chennai</p>

        <p className="fv-paper__h">Experience</p>
        <p className="fv-paper__row">
          <b>Product Analytics Intern</b>
          <i>Jun – Dec 2025</i>
        </p>
        <p className="fv-paper__txt">
          Built a <mark data-k="skill">SQL</mark> and <mark data-k="skill">Python</mark> pipeline that
          tracked repayment behaviour across 1,800 small merchants, improving{" "}
          <mark data-k="int">credit access</mark> decisions for the lending team.
        </p>
        <p className="fv-paper__row">
          <b>Founding member, Campus Fintech Club</b>
          <i>2023 – now</i>
        </p>
        <p className="fv-paper__txt">
          Ran a <mark data-k="exp">12-person team</mark> shipping workshops on UPI and{" "}
          <mark data-k="int">financial inclusion</mark>.
        </p>

        <p className="fv-paper__h">Projects</p>
        <p className="fv-paper__txt">
          Open-source <mark data-k="skill">product analytics</mark> toolkit used by three student
          startups.
        </p>
        <span className="fv-paper__scan" />
      </div>

      <ul className="fv-extract">
        <li data-k="skill">
          <span>Skills</span>
          <p>SQL, Python, product analytics</p>
        </li>
        <li data-k="exp">
          <span>Experience</span>
          <p>Fintech analytics, team leadership</p>
        </li>
        <li data-k="int">
          <span>Interests</span>
          <p>Credit access, financial inclusion</p>
        </li>
      </ul>
    </div>
  );
}

const ONLY_YOU = ["B.Tech, Computer Science", "Analytics intern", "Campus club lead"];
const SHARED = ["Credit access for small merchants", "IIT Madras network", "Open-source tooling"];
const ONLY_HIM = ["Ex-payments engineer", "Seed-stage founder", "Writes on UPI adoption"];
const OPENERS = [
  "Ask how Paysetu thinks about repayment data for merchants with thin credit files.",
  "Mention the IIT Madras connection and the analytics toolkit you built.",
  "Respond to his UPI adoption essay with one concrete observation.",
];

export function MatchPreview() {
  return (
    <div className="fv fv-match" aria-hidden="true">
      <div className="fv-venn">
        <div className="fv-venn__a">
          <span>You</span>
        </div>
        <div className="fv-venn__b">
          <span>Aarav</span>
        </div>
        <div className="fv-venn__x">
          <b>3</b>
          <span>in common</span>
        </div>
      </div>

      <div className="fv-legend">
        <div>
          <p className="fv-cap">Your background</p>
          <ul>{ONLY_YOU.map((t) => <li key={t}>{t}</li>)}</ul>
        </div>
        <div className="is-shared">
          <p className="fv-cap">Shared ground</p>
          <ul>{SHARED.map((t) => <li key={t}>{t}</li>)}</ul>
        </div>
        <div>
          <p className="fv-cap">His background</p>
          <ul>{ONLY_HIM.map((t) => <li key={t}>{t}</li>)}</ul>
        </div>
      </div>

      <div className="fv-openers">
        <p className="fv-cap">Ways to start the conversation</p>
        <ol>
          {OPENERS.map((t, i) => (
            <li key={t}>
              <span>{i + 1}</span>
              {t}
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}
