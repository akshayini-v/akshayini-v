import { Icon } from "../components/ui";
import { Link } from "../lib/router";

const HOSPITAL = [
  ["chart", "Dashboard", "Patient numbers, recent screenings and who needs attention."],
  ["calc", "New screening", "Pick a patient, enter 8 values, calculate and save the visit."],
  ["history", "Patient history", "Timeline of visits and a chart of risk, glucose, BMI and more."],
  ["file", "Reports", "All saved screenings with a PDF download for each one."],
];

const SAFE = [
  ["lock", "No names stored", "Patients are saved only by a reference ID."],
  ["layers", "Private to each hospital", "A hospital sees only its own patients."],
  ["shield", "History can't be changed", "Past visits cannot be edited or deleted."],
];

export default function Landing() {
  return (
    <>
      <section className="container hero simple">
        <div>
          <span className="eyebrow"><Icon name="pulse" size={14} /> Diabetes risk screening</span>
          <h1>Check diabetes risk.<br /><span>Track it over time.</span></h1>
          <p className="lead">GlucoTrack helps hospitals screen patients for diabetes risk and follow each patient from visit to visit.</p>
          <div className="row mt-24">
            <Link to="/login" className="btn primary lg">Hospital interface <Icon name="arrowRight" /></Link>
            <Link to="/screening" className="btn lg">Check your risk</Link>
          </div>
        </div>
      </section>

      <section className="l-section" id="hospital">
        <div className="container">
          <div className="row" style={{ justifyContent: "space-between", alignItems: "flex-end" }}>
            <div><h2>Hospital interface</h2><p className="muted">Everything your team needs after signing in.</p></div>
            <div className="row">
              <Link to="/login" className="btn primary">Open hospital interface <Icon name="arrowRight" /></Link>
              <Link to="/register" className="btn">Register a hospital</Link>
            </div>
          </div>
          <div className="grid g-4 mt-16">
            {HOSPITAL.map(([ic, t, d]) => (
              <Link key={t} to="/login" className="feature hosp-tile"><div className="fi"><Icon name={ic} size={18} /></div><h3>{t}</h3><p>{d}</p></Link>
            ))}
          </div>
        </div>
      </section>

      <section className="l-section">
        <div className="container">
          <h2>Safe by design</h2>
          <div className="grid g-3 mt-16">
            {SAFE.map(([ic, t, d]) => (
              <div key={t} className="row" style={{ alignItems: "flex-start", gap: 12, flexWrap: "nowrap" }}>
                <div className="fi-sm"><Icon name={ic} size={16} /></div>
                <div><h3 style={{ fontSize: 14.5, marginBottom: 2 }}>{t}</h3><p className="muted small">{d}</p></div>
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
