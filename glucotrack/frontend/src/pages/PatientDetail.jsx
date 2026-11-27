// Patient history: visit timeline, one trend chart (pick what to show), all-visits table, and the selected visit.
import { useCallback, useEffect, useMemo, useState } from "react";
import { LineChart } from "../components/charts";
import { Badge, Change, Empty, ErrorBox, Icon, Loading, Spinner } from "../components/ui";
import { api, downloadReport } from "../lib/api";
import { useApp } from "../lib/context";
import { FIELD, FIELDS } from "../lib/fields";
import { bandColor, fmtDate, num, pct, signed } from "../lib/format";
import { Link } from "../lib/router";

const COLORS = { risk: "var(--accent)", glucose: "var(--accent-2)", bmi: "#a78bfa", blood_pressure: "#f59e8b", insulin: "#e0b04a", skin_thickness: "#7dd3a8", pedigree: "#93a8d6", age: "#c3a4e6", pregnancies: "#9ab8c9" };
const METRICS = [["risk", "Risk"], ["glucose", "Glucose"], ["bmi", "BMI"], ["blood_pressure", "Blood pressure"], ["insulin", "Insulin"], ["skin_thickness", "Skin thickness"], ["age", "Age"], ["pregnancies", "Pregnancies"], ["pedigree", "Family history"]];

export default function PatientDetail({ reference, query }) {
  const { toast } = useApp();
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [sel, setSel] = useState(null);
  const [metric, setMetric] = useState("risk");
  const [tab, setTab] = useState("chart");
  const [downloading, setDownloading] = useState(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const d = await api(`/patients/${encodeURIComponent(reference)}`);
      setData(d);
      const idx = d.assessments.findIndex((a) => a.id === Number(query.get("visit")));
      setSel(idx >= 0 ? idx : d.assessments.length - 1);
    } catch (e) { setError(e); }
  }, [reference]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { load(); }, [load]);

  const history = data?.assessments || [];
  const points = useMemo(() => history.map((a) => ({
    t: a.assessed_at, label: `Visit ${a.visit_number}`, risk: a.probability, ...a.factors,
  })), [history]);

  const report = async (a) => {
    setDownloading(a.id);
    try { await downloadReport(a.id); toast("success", "PDF downloaded"); }
    catch (e) { toast("error", "Could not create the PDF", e.message); }
    finally { setDownloading(null); }
  };

  if (error) return <div className="container page"><ErrorBox error={error} retry={error.status === 404 ? null : load} />
    <div className="mt-16"><Link to="/app/patients" className="btn">Back to patients</Link></div></div>;
  if (!data) return <div className="container page"><Loading /></div>;

  const { patient, analytics: an } = data;
  const cur = history[sel];
  const newLink = `/app/screen?ref=${encodeURIComponent(patient.reference_id)}`;
  const isRisk = metric === "risk";
  const maxRisk = Math.max(0, ...history.map((a) => a.probability));

  return (
    <div className="container page">
      <div className="page-head">
        <div>
          <div className="small muted"><Link to="/app/patients">Patients</Link> / {patient.reference_id}</div>
          <h1 className="mono" style={{ fontSize: 26, marginTop: 4 }}>{patient.reference_id}</h1>
        </div>
        <Link to={newLink} className="btn primary"><Icon name="plus" /> New screening</Link>
      </div>

      {history.length === 0 ? (
        <div className="card"><Empty icon="history" title="No screenings yet" text="The history and charts appear after the first visit."
          action={<Link to={newLink} className="btn primary">Record first screening</Link>} /></div>
      ) : (
        <>
          <div className="card summary-strip">
            <div className="item"><div className="l">Latest risk</div><div className="v" style={{ color: bandColor(an.risk.latest_band) }}>{pct(an.risk.latest)} <Badge band={an.risk.latest_band} /></div></div>
            <div className="item"><div className="l">Since last visit</div><div className="v"><Change value={an.risk.change_since_previous} /></div></div>
            <div className="item"><div className="l">Since first visit</div><div className="v"><Change value={an.visits > 1 ? an.risk.change_since_first : null} /></div></div>
            <div className="item"><div className="l">Visits</div><div className="v">{an.visits}</div></div>
            <p className="small muted" style={{ flex: "1 1 300px" }}>{an.summary}</p>
          </div>

          <div className="card mt-16">
            <div className="card-head"><h3>Visits</h3><span className="tiny faint">Click a visit to see it below</span></div>
            <div className="timeline" role="listbox" aria-label="Visits">
              {history.map((a, i) => (
                <div className="tl-item" key={a.id}>
                  <span className="tl-dot" style={{ background: bandColor(a.risk_band) }} />
                  <button className={`tl-card ${i === sel ? "on" : ""}`} onClick={() => setSel(i)} role="option" aria-selected={i === sel}>
                    <div className="date">Visit {a.visit_number} · {fmtDate(a.assessed_at)}</div>
                    <div className="p" style={{ color: bandColor(a.risk_band) }}>{pct(a.probability)}</div>
                    <div className="kv">{i > 0 ? <Change value={a.probability - history[i - 1].probability} /> : <span className="faint">first visit</span>}</div>
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="card mt-16">
            <div className="tabs" role="tablist">
              <button role="tab" aria-selected={tab === "chart"} className={tab === "chart" ? "on" : ""} onClick={() => setTab("chart")}>Chart</button>
              <button role="tab" aria-selected={tab === "table"} className={tab === "table" ? "on" : ""} onClick={() => setTab("table")}>All values</button>
            </div>
            {tab === "chart" ? (
              <>
                <div className="seg" style={{ marginBottom: 12 }} aria-label="What to show">
                  {METRICS.map(([k, l]) => <button key={k} className={metric === k ? "on" : ""} onClick={() => setMetric(k)}>{l}</button>)}
                </div>
                <LineChart points={points} height={300} selected={sel} onSelect={setSel}
                  yDomain={isRisk ? [0, Math.min(1, Math.max(0.6, Math.ceil((maxRisk + 0.1) * 10) / 10))] : undefined}
                  yFormat={isRisk ? (v) => `${Math.round(v * 100)}%` : (v) => num(v)}
                  thresholds={isRisk ? [{ value: 0.3, label: "Moderate 30%", color: "var(--mod)" }, { value: 0.5, label: "High 50%", color: "var(--high)" }] : []}
                  series={[{ key: metric, label: isRisk ? "Risk" : FIELD[metric].label, color: COLORS[metric], area: isRisk,
                    format: isRisk ? (v) => pct(v) : (v) => `${num(v)} ${FIELD[metric].unit}` }]}
                  ariaLabel={`${isRisk ? "Risk" : FIELD[metric].label} across visits`} />
              </>
            ) : (
              <div style={{ overflowX: "auto" }}>
                <table className="data">
                  <thead><tr><th></th>{history.map((a, i) => <th key={a.id} className="r" style={{ cursor: "pointer", color: i === sel ? "var(--accent-2)" : undefined }} onClick={() => setSel(i)}>Visit {a.visit_number}<div className="tiny faint" style={{ fontWeight: 500 }}>{fmtDate(a.assessed_at)}</div></th>)}</tr></thead>
                  <tbody>
                    <tr><td><b>Risk</b></td>{history.map((a) => <td key={a.id} className="r num" style={{ color: bandColor(a.risk_band), fontWeight: 650 }}>{pct(a.probability)}</td>)}</tr>
                    {FIELDS.map((f) => (
                      <tr key={f.key}><td>{f.short || f.label} <span className="faint tiny">{f.unit === "count" || f.unit === "score" ? "" : f.unit}</span></td>
                        {history.map((a) => <td key={a.id} className="r num">{num(a.factors[f.key])}</td>)}</tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {cur && (
            <div className="card mt-16">
              <div className="card-head">
                <div><h3>Visit {cur.visit_number} · {fmtDate(cur.assessed_at)}</h3><p>Recorded by {cur.created_by_name || "unknown"}</p></div>
                <button className="btn primary" onClick={() => report(cur)} disabled={downloading === cur.id}>
                  {downloading === cur.id ? <Spinner /> : <Icon name="download" />} Download PDF</button>
              </div>
              <p style={{ color: "var(--text-2)" }}>{cur.explanation}</p>
              {cur.notes && <p className="small muted mt-8">Note: {cur.notes}</p>}
              <div className="form-grid mt-16" style={{ gap: 12 }}>
                {FIELDS.map((f) => {
                  const prev = sel > 0 ? history[sel - 1].factors[f.key] : null;
                  return (
                    <div key={f.key}>
                      <div className="tiny muted">{f.short || f.label}</div>
                      <div className="num"><b style={{ fontSize: 16 }}>{num(cur.factors[f.key])}</b> <span className="tiny faint">{f.unit === "count" || f.unit === "score" ? "" : f.unit}</span>
                        {prev != null && cur.factors[f.key] !== prev && <span className="tiny faint"> ({signed(cur.factors[f.key] - prev, f.key === "pedigree" ? 3 : 1)})</span>}</div>
                    </div>
                  );
                })}
              </div>
              <p className="tiny faint mt-16"><Icon name="alert" size={12} /> Screening estimate only, not a diagnosis.</p>
            </div>
          )}
        </>
      )}
    </div>
  );
}
