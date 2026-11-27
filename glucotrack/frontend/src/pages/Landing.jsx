import { Gauge } from "../components/charts";
import { Change, Icon } from "../components/ui";
import { Link } from "../lib/router";

const WHAT = [
  ["Screen a patient", "Choose a patient, enter the eight measurements and see the estimate with the factors behind it. Save the result as a visit."],
  ["Keep every visit", "A saved visit cannot be edited or deleted. The history shows how the estimate changed from the visit before."],
  ["Write a report", "Download a PDF for any visit. It lists the factors, the previous visit and the limits of the estimate."],
];

const LIMITS = [
  ["It is not a diagnosis", "A risk band is a statistical estimate. Confirm with an HbA1c or fasting glucose test before acting on it."],
  ["It is not checked for every group", "The model was trained on adult women of Pima heritage. Results for other groups have not been validated."],
  ["It does not store names", "Patients are identified only by a reference ID. Keep names out of IDs and notes."],
];

/* One worked example, labelled as an example. Numbers are illustrative. */
function ExampleResult() {
  return (
    <div className="example" aria-label="Example screening result">
      <div className="head">
        <span className="id">RGH-1004</span>
        <span className="small muted">Visit 3</span>
      </div>
      <div className="result-top" style={{ alignItems: "center" }}>
        <Gauge p={0.34} band="Moderate" />
        <div className="lede" style={{ fontSize: 15 }}>
          Glucose and BMI account for most of this estimate. Risk is up since the previous visit.
        </div>
      </div>
      <div className="compare mt-16">
        <span><span className="k">Risk </span><span className="num">29% → 34%</span></span>
        <Change value={0.05} />
        <span className="k">since visit 2</span>
      </div>
      <div className="mt-16">
        <div className="effect"><span>Glucose<span className="val">148</span></span><span className="eff up">▲ clearly raises risk</span></div>
        <div className="effect"><span>BMI<span className="val">33.6</span></span><span className="eff up">▲ slightly raises risk</span></div>
        <div className="effect"><span>Age<span className="val">52</span></span><span className="eff up">▲ slightly raises risk</span></div>
      </div>
      <p className="caption">Example data, not a real patient.</p>
    </div>
  );
}

export default function Landing() {
  return (
    <>
      <section className="container hero">
        <div>
          <h1>Track diabetes risk <em>one visit at a time</em></h1>
          <p className="lead">
            GlucoTrack estimates diabetes risk from eight routine measurements and keeps each visit, so staff can see how the estimate changes over time.
            It is a screening aid, not a diagnosis.
          </p>
          <div className="row mt-32">
            <Link to="/login" className="btn primary lg">Hospital sign in <Icon name="arrowRight" /></Link>
            <Link to="/screening" className="btn lg">Check your risk</Link>
          </div>
          <p className="note-line">The public check does not store anything you enter.</p>
        </div>
        <ExampleResult />
      </section>

      <section className="container l-section">
        <div className="intro">
          <h2>What the hospital app does</h2>
          <p>Three jobs, in the order a clinic uses them.</p>
        </div>
        <div className="rows">
          {WHAT.map(([t, d], i) => (
            <div key={t}>
              <div className="rowhead"><span className="idx">0{i + 1}</span><h3>{t}</h3></div>
              <p>{d}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="container l-section">
        <div className="intro">
          <h2>What it does not do</h2>
          <p>Read these before relying on a result.</p>
        </div>
        <div className="rows">
          {LIMITS.map(([t, d], i) => (
            <div key={t}>
              <div className="rowhead"><span className="idx">0{i + 1}</span><h3>{t}</h3></div>
              <p>{d}</p>
            </div>
          ))}
        </div>
      </section>

      <footer className="footer">
        <div className="container row" style={{ justifyContent: "space-between" }}>
          <span>GlucoTrack is a research prototype.</span>
          <span>Screening only. Not a medical diagnosis.</span>
        </div>
      </footer>
    </>
  );
}
