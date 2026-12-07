import type { Metadata } from "next";

/* TEMPORARY: visual QA for the design foundation + custom cursor.
   Delete the whole src/app/design-preview folder when you're done. */
export const metadata: Metadata = {
  title: "Design preview",
  robots: { index: false, follow: false },
};

const swatches = [
  { name: "Midnight", hex: "#071321", cls: "bg-midnight" },
  { name: "Deep blue", hex: "#142B45", cls: "bg-deep" },
  { name: "Ice blue", hex: "#70B9FF", cls: "bg-ice" },
  { name: "Fire red", hex: "#FF514A", cls: "bg-fire" },
  { name: "Frost white", hex: "#F3F6FA", cls: "bg-frost" },
];

export default function DesignPreview() {
  return (
    <main className="container-rf section-rf flex flex-col gap-20">
      <header className="flex flex-col items-start gap-6">
        <span className="badge">Design preview · temporary</span>
        <p className="eyebrow">Set 1 + Set 2</p>
        <h1>
          Cold strategy. <span className="text-gradient-forge">Burning ambition.</span>
        </h1>
        <p className="max-w-2xl text-lg text-secondary">
          Move your mouse around. The cursor enlarges on interactive elements, turns fire red on
          important actions, and the two primary buttons pull gently toward you.
        </p>
        <div className="flex flex-wrap items-center gap-4">
          <button className="btn btn-primary btn-lg" data-magnetic>
            Start forging
          </button>
          <button className="btn btn-secondary btn-lg" data-magnetic>
            Find founders
          </button>
          <button className="btn btn-outline btn-lg">Outline</button>
          <button className="btn btn-ghost btn-lg">Ghost</button>
          <button className="btn btn-primary btn-lg" disabled>
            Disabled
          </button>
        </div>
      </header>

      <section className="flex flex-col gap-6">
        <h2>Palette</h2>
        <div className="grid grid-cols-2 gap-4 md:grid-cols-5">
          {swatches.map((s) => (
            <div key={s.name} className="card flex flex-col gap-3 p-4">
              <div className={`${s.cls} h-16 rounded-md border border-border-default`} />
              <div>
                <p className="text-sm font-semibold">{s.name}</p>
                <p className="font-mono text-xs text-muted">{s.hex}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="flex flex-col gap-6">
        <h2>Cards</h2>
        <div className="grid gap-6 md:grid-cols-3">
          <div className="card">
            <p className="eyebrow mb-2">Static</p>
            <h3 className="mb-2">Plain card</h3>
            <p className="text-secondary">Surface gradient, hairline border, soft depth.</p>
          </div>
          <a href="#links" className="card card-interactive block text-frost">
            <p className="eyebrow mb-2">Interactive</p>
            <h3 className="mb-2">Hover me</h3>
            <p className="text-secondary">Lifts, glows ice, and enlarges the cursor.</p>
          </a>
          <a
            href="#links"
            data-cursor="fire"
            className="card card-highlight card-interactive block text-frost"
          >
            <p className="eyebrow mb-2">Highlight · fire cursor</p>
            <h3 className="mb-2">Important</h3>
            <p className="text-secondary">Opted into the fire cursor with data-cursor.</p>
          </a>
        </div>
      </section>

      <section className="flex flex-col gap-6" id="links">
        <h2>Form controls</h2>
        <div className="card-glass grid gap-6 p-6 md:grid-cols-2">
          <div>
            <label className="label" htmlFor="pv-name">
              Your name
            </label>
            <input id="pv-name" className="input" placeholder="Type here (native I-beam stays)" />
            <p className="field-hint">Cursor hides over text fields on purpose.</p>
          </div>
          <div>
            <label className="label" htmlFor="pv-email">
              Email
            </label>
            <input id="pv-email" className="input" defaultValue="not-an-email" aria-invalid="true" />
            <p className="field-error">Enter a valid email address.</p>
          </div>
          <div>
            <label className="label" htmlFor="pv-role">
              Target role
            </label>
            <select id="pv-role" className="select" defaultValue="swe">
              <option value="swe">Software engineer</option>
              <option value="pm">Product manager</option>
            </select>
          </div>
          <div>
            <label className="label" htmlFor="pv-msg">
              Message
            </label>
            <textarea id="pv-msg" className="textarea" placeholder="Select this text to test selection…" />
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <span className="badge">Ice badge</span>
          <span className="badge badge-fire">Fire badge</span>
          <a href="#links">A plain text link</a>
        </div>
      </section>
    </main>
  );
}
