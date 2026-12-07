const ITEMS = [
  {
    n: "01",
    title: "Discover",
    text: "Indian startup founders matched to your interests, skills and goals.",
  },
  {
    n: "02",
    title: "Connect",
    text: "See the shared schools, communities and people that lead to them.",
  },
  {
    n: "03",
    title: "Write",
    text: "Personalised emails drafted from real context, ready to refine and send.",
  },
];

/** Full-width typographic index along the foot of the hero: what, how, and for whom at a glance. */
export function HeroIndex() {
  return (
    <ol className="rf-index">
      {ITEMS.map((item, i) => (
        <li key={item.n} style={{ animationDelay: `${1 + i * 0.12}s` }}>
          <span className="rf-index__n">{item.n}</span>
          <div>
            <h2>{item.title}</h2>
            <p>{item.text}</p>
          </div>
        </li>
      ))}
    </ol>
  );
}
