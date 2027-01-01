import { useState } from "react";
import sample from "../../lib/homeSample.json";
import { formatNumber, showValue } from "../../lib/values.js";
import { Ink, Marked } from "../common/Ink.jsx";
import { Switch } from "../common/Switch.jsx";
import { useSeen } from "./useHome.js";

const { asWritten, cleaned } = sample.regions;
const keyOf = (name) => (name ?? "").trim().toUpperCase();
const averageOf = (view, name) => Math.round(view.rows.find((r) => r.name === name).average);
/** NORTH -> North: the spelling people know, not the one the query makes. */
const nameOf = (name) => (name === null ? "blank" : showValue(asWritten.rows.find((r) => keyOf(r.name) === name)?.name ?? name));
const MOST = asWritten.rows[0].average;

// One bar per spelling. In the cleaned view the main spelling keeps its bar and the others slide into it.
const BARS = asWritten.rows.map((row, i) => {
  const isMain = !asWritten.rows.some((r) => keyOf(r.name) === keyOf(row.name) && r.orders > row.orders);
  const index = cleaned.rows.findIndex((r) => r.name === keyOf(row.name));
  return { ...row, place: i, isMain, after: index < 0 ? null : { ...cleaned.rows[index], place: index } };
});

function BarName({ name, isMain, draw, delay }) {
  const text = name === null ? "blank" : showValue(name);
  const mark = name === null ? "box" : "caps";
  if ((name !== null && isMain) || !draw) return <span className={`marked ${name === null ? "home-blank" : ""}`}>{text}</span>;
  return <Marked mark={mark} seed={7} draw delay={delay} className={name === null ? "home-blank" : ""}>{text}</Marked>;
}

/** What the marks are worth: the same chart from the file as written, and cleaned. */
export function RegionStory() {
  const [view, setView] = useState("asWritten");
  const [ref, seen] = useSeen();
  const isClean = view === "cleaned";
  const { sql, rows } = sample.regions[view];

  return (
    <section className="home-section home-story" aria-labelledby="home-story">
      <div>
        <h2 id="home-story">One typo made North look best</h2>
        <p className="home-lead" role="status">
          {isClean
            ? `With the spellings joined, and blank regions and two orders priced 100 times too high left out, East leads. North drops from ${averageOf(asWritten, "North")} to ${averageOf(cleaned, "NORTH")}.`
            : "One of its 47 orders is headphones at 14900 instead of 149. West and East are each split in two."}
        </p>
        <p className="home-figures" aria-hidden="true">
          <b>{averageOf(asWritten, "North")}</b>
          <svg viewBox="0 0 60 24" width="60" height="24"><path d="M2 12h54M46 3l10 9-10 9" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" /></svg>
          <b>{averageOf(cleaned, "NORTH")}</b>
          <span>North&apos;s average order, before and after</span>
        </p>
      </div>

      <div>
        <div className="home-chart-head">
          <h3>Average order by region</h3>
          <Switch
            label="Which data to use"
            value={view}
            onChange={setView}
            options={[{ value: "asWritten", label: "As written" }, { value: "cleaned", label: "Cleaned", tone: "blue" }]}
          />
        </div>
        <ul className="sr">
          {rows.map((r) => <li key={r.name}>{isClean ? nameOf(r.name) : r.name === null ? "blank" : showValue(r.name)}: {r.average}, {r.orders} orders</li>)}
        </ul>
        <div ref={ref} className={`home-regions ${isClean ? "home-regions--clean" : ""}`} aria-hidden="true">
          {BARS.map((bar) => {
            const shown = isClean ? bar.after ?? bar : bar;
            const isGone = isClean && !(bar.after && bar.isMain);
            return (
              <div key={String(bar.name)} className={isGone ? "home-merged" : ""} style={{ "--place": shown.place, "--share": shown.average / MOST }}>
                <BarName name={bar.name} isMain={bar.isMain} draw={seen && !isClean} delay={0.5 + bar.place * 0.08} />
                <i className={!isClean && bar.place === 0 ? "home-wrong" : ""} />
                <b>
                  {formatNumber(shown.average)}
                  <small>{shown.orders} orders</small>
                  {!isClean && bar.place === 0 && seen && <Ink type="circle" width={54} height={25} seed={9} draw delay={0.9} />}
                </b>
              </div>
            );
          })}
        </div>
        <details className="home-sql">
          <summary>See the SQL</summary>
          <pre tabIndex={0}><code>{sql}</code></pre>
        </details>
      </div>
    </section>
  );
}
