import { useDataDoc } from "../../context/DataDocContext.jsx";
import { SENDS } from "../../lib/aiPayload.js";
import sample from "../../lib/homeSample.json";
import { Grade } from "../common/Grade.jsx";
import { Marked } from "../common/Ink.jsx";
import { AskSample } from "./AskSample.jsx";
import { RegionStory } from "./RegionStory.jsx";
import { SampleSheet } from "./SampleSheet.jsx";
import { useOpenSample } from "./useHome.js";
import "../../styles/home.css";

const IS_TOUCH = window.matchMedia?.("(hover: none)").matches; // Nothing to drop with.
const SENT = [
  { action: "Open a file, look at its problems, run SQL", sends: "Nothing. It all happens in this browser." },
  { action: "Ask a question in plain English", sends: `Google Gemini gets ${SENDS.query}.` },
  { action: "Ask for a written summary", sends: `Google Gemini gets ${SENDS.insights}.` },
];

/** The first page: the product at work on the sample file, before anything is clicked. Its numbers are in homeSample.json. */
export function HomePage() {
  const { fileInputRef } = useDataDoc();
  const openSample = useOpenSample();
  const chooseFile = () => fileInputRef.current?.click();

  return (
    <div className="home">
      <section className="home-hero">
        {/* First, so the title flows around it on a phone. */}
        <div className="home-grade">
          <span className="sr">The sample file below gets </span>
          <Grade score={sample.score} size="l" draw delay={2.1}>
            <span className="home-grade-count">{sample.problemCount} problems</span>
          </Grade>
        </div>
        <h1>
          A <Marked as="em" mark="under" seed={3} draw delay={0.1}>red pen</Marked> <br className="home-break" />for messy spreadsheets
        </h1>
        <div className="home-pitch">
          <p className="home-sub">
            Open a CSV and DataDoc circles the odd numbers, strikes out the repeats and points at the blanks.
          </p>
          <div className="home-start">
            <button type="button" className="btn" onClick={() => openSample()}>Try the sample file</button>
            <button type="button" className="btn btn--line" onClick={chooseFile}>Open my CSV</button>
            <p>Your file is read in this browser. No sign-up, and no AI needed for any of this.</p>
          </div>
        </div>
      </section>

      <SampleSheet />
      <RegionStory />
      <AskSample />

      <section className="home-section" aria-labelledby="home-sent">
        <h2 id="home-sent">What leaves your browser</h2>
        <table className="home-sent">
          <thead className="sr">
            <tr>
              <th scope="col">When you</th>
              <th scope="col">What is sent</th>
            </tr>
          </thead>
          <tbody>
            {SENT.map(({ action, sends }) => (
              <tr key={action}>
                <th scope="row">{action}</th>
                <td>{sends}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="home-small">
          An AI request is sent only when you ask. With two files open, a question also sends the second one&apos;s name and
          columns.
        </p>
      </section>

      <section className="home-section home-yours" aria-labelledby="home-yours">
        <div className="home-drop">
          <h2 id="home-yours">Now try yours</h2>
          <button type="button" onClick={chooseFile}>{IS_TOUCH ? "Choose a CSV from this device." : "Drop a CSV anywhere on this page, or click to choose one."}</button>
          <p>Your file is never changed.</p>
          <p className="home-what">A CSV is a spreadsheet saved as plain text. In Excel or Google Sheets: File, then Save as or Download, then CSV.</p>
        </div>
        <div className="home-no-file">
          <p>No file handy?</p>
          <button type="button" className="btn" onClick={() => openSample()}>Try the sample file</button>
        </div>
      </section>
    </div>
  );
}
