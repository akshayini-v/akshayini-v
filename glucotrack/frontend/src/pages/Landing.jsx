import { Gauge } from "../components/charts";
import { Badge, Icon } from "../components/ui";
import { Link } from "../lib/router";

const TOOLS = [
  ["chart", "Dashboard", "Patient numbers, recent screenings and who needs attention."],
  ["calc", "New screening", "Choose a patient, enter the eight values, calculate and save the visit."],
  ["history", "Patient history", "Every visit on one timeline, with a trend chart for risk, glucose, BMI and more."],
  ["file", "Reports", "All saved screenings, each with a PDF download."],
];

const PRIVACY = [
  ["lock", "No names stored", "Patients are identified only by a reference ID."],
  ["layers", "Kept apart by hospital", "A hospital sees only its own patients."],
  ["shield", "Past visits are fixed", "A saved visit cannot be edited or deleted."],
];

/* A plausible result, shown as an example of what the hospital screen looks like. */
function ExampleResult() {
  return (
    <div className="hero-preview" aria-label="Example screening result">
      <div className="card-head">
        <div className="row" style={{ gap: 10 }}>
          <span className="mono" style={{ fontWeight: 600 }}>RGH-1004</span>
          <span className="small muted">Visit 3</span>
        </div>
        <Badge band="Moderate">Moderate risk</Badge>
      </div>
      <div className="result-top">
        <Gauge p={0.34} band="Moderate" />
        <p style={{ flex: 1, minWidth: 0, color: "var(--text-2)", fontSize: 15 }}>
          Glucose and BMI are the main factors raising this estimate.
        </p>
      </div>
      <div className="compare mt-16">
        <span>Risk <b className="num">29% → 34%</b> <span className="chg-up num">+5 pts ↑</span></span>
        <span className="muted small">vs visit 2</span>
      </div>
      <div className="divider" />
      <div className="effect"><span>Glucose <span className="faint num">148</span></span><span className="eff up">▲ clearly raises risk</span></div>
      <div className="effect"><span>BMI <span className="faint num">33.6</span></span><span className="eff up">▲ slightly raises risk</span></div>
      <div className="effect"><span>Age <span className="faint num">52</span></span><span className="eff up">▲ slightly raises risk</span></div>
    </div>
  );
}

export default function Landing() {
  return (
    <>
      <section className="container hero">
        <div>
          <p className="eyebrow"><Icon name="pulse" size={14} /> Diabetes risk screening</p>
          <h1>Screen for diabetes risk<br /><span>and follow each patient visit by visit</span></h1>
          <p className="lead">Eight routine measurements give a risk estimate. Each visit is saved, so the trend stays in view.</p>
          <div className="row mt-24">
            <Link to="/login" className="btn primary lg">Hospital sign in <Icon name="arrowRight" /></Link>
            <Link to="/screening" className="btn lg">Check your risk</Link>
          </div>
        </div>
        <ExampleResult />
      </section>

      <section className="l-section" id="hospital">
        <div className="container">
          <div className="row" style={{ justifyContent: "space-between", alignItems: "flex-end" }}>
            <div>
              <h2>Hospital interface</h2>
              <p className="muted">Everything your team needs after signing in.</p>
            </div>
            <Link to="/register" className="btn">Register a hospital</Link>
          </div>
          <div className="grid g-4 mt-24">
            {TOOLS.map(([ic, t, d]) => (
              <Link key={t} to="/login" className="feature hosp-tile">
                <div className="fi"><Icon name={ic} size={18} /></div>
                <h3>{t}</h3>
                <p>{d}</p>
              </Link>
            ))}
          </div>
        </div>
      </section>

      <section className="l-section">
        <div className="container">
          <h2>How patient data is kept</h2>
          <div className="grid g-3 mt-24">
            {PRIVACY.map(([ic, t, d]) => (
              <div key={t} className="row" style={{ alignItems: "flex-start", gap: 12, flexWrap: "nowrap" }}>
                <div className="fi-sm"><Icon name={ic} size={16} /></div>
                <div><h3 style={{ fontSize: 15, marginBottom: 2 }}>{t}</h3><p className="muted small">{d}</p></div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <footer className="footer">
        <div className="container row" style={{ justifyContent: "space-between" }}>
          <span>GlucoTrack · research prototype</span>
          <span>Screening only. Not a medical diagnosis.</span>
        </div>
      </footer>
    </>
  );
}
