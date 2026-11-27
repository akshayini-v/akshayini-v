// Hospital screening workflow: choose or create a patient, enter eight measurements, calculate, then save as a new visit.
import { useEffect, useState } from "react";
import { FactorForm, ResultPanel, ResultPlaceholder } from "../components/screening";
import { Badge, ErrorBox, Field, Icon, Spinner } from "../components/ui";
import { api, downloadReport } from "../lib/api";
import { useApp } from "../lib/context";
import { EMPTY, FIELDS, toNumbers, validateFactors } from "../lib/fields";
import { fmtDate, pct } from "../lib/format";
import { Link, navigate } from "../lib/router";

const today = () => new Date().toISOString().slice(0, 10);

function PatientPicker({ onPick, initialRef }) {
  const { toast } = useApp();
  const [mode, setMode] = useState("existing");
  const [q, setQ] = useState(initialRef || "");
  const [list, setList] = useState([]);
  const [loading, setLoading] = useState(false);
  const [form, setForm] = useState({ reference_id: "", sex: "unspecified", birth_year: "", notes: "" });
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (mode !== "existing") return;
    setLoading(true);
    const t = setTimeout(() => {
      api(`/patients?limit=8&q=${encodeURIComponent(q)}`).then((r) => setList(r.items)).catch(setError).finally(() => setLoading(false));
    }, 200);
    return () => clearTimeout(t);
  }, [q, mode]);

  const generate = async () => {
    try { const r = await api("/patients/next-reference"); setForm((f) => ({ ...f, reference_id: r.reference_id })); }
    catch (e) { setError(e); }
  };
  useEffect(() => { if (mode === "new" && !form.reference_id) generate(); }, [mode]); // eslint-disable-line react-hooks/exhaustive-deps

  const create = async (e) => {
    e.preventDefault();
    setBusy(true); setError(null); setErrors({});
    try {
      const p = await api("/patients", { method: "POST", body: { ...form, birth_year: form.birth_year ? Number(form.birth_year) : null } });
      toast("success", "Patient created", `Reference ID ${p.reference_id}`);
      onPick({ ...p, visits: 0 });
    } catch (err) { setErrors(err.fields || {}); setError(err); } finally { setBusy(false); }
  };

  return (
    <div className="card">
      <div className="card-head">
        <h2>Patient</h2>
        <div className="seg" role="tablist">
          <button type="button" className={mode === "existing" ? "on" : ""} onClick={() => setMode("existing")}>Existing</button>
          <button type="button" className={mode === "new" ? "on" : ""} onClick={() => setMode("new")}>New</button>
        </div>
      </div>
      {mode === "existing" ? (
        <>
          <div className="input-wrap">
            <input className="input mono" aria-label="Search by reference ID" placeholder="Reference ID, for example RGH-1004" value={q} onChange={(e) => setQ(e.target.value)} autoFocus />
            <span className="suffix">{loading ? <Spinner /> : <Icon name="search" />}</span>
          </div>
          <div className="mt-16">
            {list.length === 0 && !loading && (
              <p className="small muted" style={{ padding: "8px 0" }}>No matching patients. <button type="button" className="link-btn" onClick={() => setMode("new")}>Register a new patient</button></p>
            )}
            {list.map((p) => (
              <button type="button" key={p.id} className="list-row" style={{ padding: "14px 10px" }} onClick={() => onPick(p)}>
                <span className="mono" style={{ minWidth: 110 }}>{p.reference_id}</span>
                <span className="small muted" style={{ flex: 1 }}>{p.visits} visit{p.visits === 1 ? "" : "s"}{p.last_assessed_at ? `, last on ${fmtDate(p.last_assessed_at)}` : ", not screened yet"}</span>
                {p.last_risk_band && <span className="small num">{pct(p.last_probability)}</span>}
                {p.last_risk_band && <Badge band={p.last_risk_band} />}
                <Icon name="arrowRight" />
              </button>
            ))}
          </div>
        </>
      ) : (
        <form onSubmit={create} noValidate>
          <div className="form-grid">
            <Field label="Reference ID" error={errors.reference_id} hint="Use an ID only. Do not enter a name." className="span-2" htmlFor="np-ref">
              <div className="row" style={{ flexWrap: "nowrap", gap: 8 }}>
                <input id="np-ref" className="input mono" value={form.reference_id} onChange={(e) => setForm({ ...form, reference_id: e.target.value.toUpperCase() })} />
                <button type="button" className="btn" onClick={generate} title="Suggest the next free reference ID"><Icon name="refresh" /> Suggest</button>
              </div>
            </Field>
            <Field label="Sex" htmlFor="np-sex">
              <select id="np-sex" className="input" value={form.sex} onChange={(e) => setForm({ ...form, sex: e.target.value })}>
                <option value="unspecified">Not specified</option><option value="female">Female</option><option value="male">Male</option><option value="other">Other</option>
              </select>
            </Field>
            <Field label="Birth year" error={errors.birth_year} hint="Optional" htmlFor="np-by">
              <input id="np-by" className="input num" type="number" min="1900" max={new Date().getFullYear()} value={form.birth_year} onChange={(e) => setForm({ ...form, birth_year: e.target.value })} />
            </Field>
          </div>
          {error && <div className="mt-16"><ErrorBox error={error} /></div>}
          <div className="row mt-24"><button className="btn primary" type="submit" disabled={busy}>{busy && <Spinner />} Create and continue</button></div>
        </form>
      )}
    </div>
  );
}

export default function NewScreening({ query }) {
  const { confirm, toast } = useApp();
  const [patient, setPatient] = useState(null);
  const [last, setLast] = useState(null);
  const [values, setValues] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [visitDate, setVisitDate] = useState(today());
  const [notes, setNotes] = useState("");
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [saved, setSaved] = useState(null);
  const initialRef = query.get("ref") || "";

  const pick = async (p) => {
    setPatient(p); setLast(null); setResult(null); setSaved(null);
    if (p.visits > 0) {
      try {
        const h = await api(`/patients/${encodeURIComponent(p.reference_id)}/assessments`);
        setLast(h[h.length - 1] || null);
      } catch (e) { setError(e); }
    }
  };
  useEffect(() => {
    if (!initialRef) return;
    api(`/patients/${encodeURIComponent(initialRef)}`).then((d) => pick({ ...d.patient, visits: d.assessments.length })).catch(() => {});
  }, [initialRef]); // eslint-disable-line react-hooks/exhaustive-deps

  const change = (v) => { setValues(v); setResult(null); };

  const calculate = async (e) => {
    e?.preventDefault();
    const errs = validateFactors(values);
    setErrors(errs);
    if (Object.keys(errs).length) { setError({ message: "Complete all eight measurements with valid values." }); return; }
    setBusy(true); setError(null);
    try {
      const r = await api("/screening/assess", { method: "POST", body: toNumbers(values) });
      setResult({ ...r, _values: toNumbers(values) });
    } catch (err) { setErrors(err.fields || {}); setError(err); } finally { setBusy(false); }
  };

  const save = async () => {
    const visitNo = (patient.visits || 0) + 1;
    const ok = await confirm({
      title: `Save visit ${visitNo} for ${patient.reference_id}?`,
      message: <>The result is {pct(result.probability)}, {result.risk_band.toLowerCase()} risk. Saved visits cannot be edited later.</>,
      confirmLabel: "Save visit",
    });
    if (!ok) return;
    setBusy(true); setError(null);
    try {
      const a = await api(`/patients/${encodeURIComponent(patient.reference_id)}/assessments`, {
        method: "POST", body: { factors: toNumbers(values), assessed_on: visitDate || null, notes },
      });
      setSaved(a);
      setPatient({ ...patient, visits: visitNo });
      toast("success", "Screening saved", `Visit ${a.visit_number} recorded for ${patient.reference_id}.`);
    } catch (err) { setErrors(err.fields || {}); setError(err); } finally { setBusy(false); }
  };

  const reset = () => { setPatient(null); setLast(null); setValues(EMPTY); setErrors({}); setResult(null); setSaved(null); setNotes(""); setVisitDate(today()); setError(null); };

  const report = async () => {
    try { await downloadReport(saved.id); toast("success", "Report downloaded"); } catch (e) { toast("error", "Report failed", e.message); }
  };

  return (
    <div className="container page">
      <div className="page-head">
        <div><h1>Screen a patient</h1><p>Choose the patient, enter the eight measurements, then save the result as a visit.</p></div>
        {patient && !saved && <button className="btn ghost" onClick={reset}>Start again</button>}
      </div>

      {!patient ? <PatientPicker onPick={pick} initialRef={initialRef} /> : (
        <div className="card flat row" style={{ padding: "16px 20px" }}>
          <div><div className="tiny muted">Patient</div><span className="mono" style={{ fontSize: 15 }}>{patient.reference_id}</span></div>
          <div style={{ marginLeft: 24 }}><div className="tiny muted">Visits so far</div><span>{patient.visits || 0}</span></div>
          {last && <div style={{ marginLeft: 24 }}><div className="tiny muted">Last screening</div><span>{fmtDate(last.assessed_at)}</span> <span className="num">{pct(last.probability)}</span> <Badge band={last.risk_band} /></div>}
          <span className="spacer" />
          {(patient.visits || 0) > 0 && <Link className="btn sm" to={`/app/patients/${encodeURIComponent(patient.reference_id)}`}>View history</Link>}
          {!saved && <button className="btn sm ghost" onClick={reset}>Change patient</button>}
        </div>
      )}

      {patient && !saved && (
        <div className="grid g-form mt-24">
          <form className="card" onSubmit={calculate} noValidate>
            <div className="card-head">
              <h2>Measurements</h2>
              {last && <button type="button" className="btn sm" onClick={() => change(Object.fromEntries(FIELDS.map((f) => [f.key, String(last.factors[f.key])])))}>
                <Icon name="history" size={14} /> Copy last visit</button>}
            </div>
            <FactorForm values={values} errors={errors} onChange={change} disabled={busy} idPrefix="hs" />
            <div className="form-grid mt-24">
              <Field label="Visit date" error={errors.assessed_on} htmlFor="hs-date">
                <input id="hs-date" type="date" className="input" value={visitDate} max={today()} onChange={(e) => setVisitDate(e.target.value)} />
              </Field>
              <Field label="Note (optional)" className="span-3" htmlFor="hs-notes">
                <input id="hs-notes" className="input" maxLength={1000} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="For example, follow-up after diet advice" />
              </Field>
            </div>
            {error && <div className="mt-16"><ErrorBox error={error} /></div>}
            <div className="row mt-24">
              <button className="btn primary lg" type="submit" disabled={busy}>{busy && !result ? <><Spinner /> Calculating</> : <><Icon name="calc" /> Calculate</>}</button>
              <button className="btn lg ghost" type="button" disabled={busy} onClick={() => { change(EMPTY); setErrors({}); }}>Clear</button>
            </div>
          </form>
          <div className="stack">
            {result ? (
              <>
                <ResultPanel result={result} previous={last} title="Result, not saved yet" />
                <button className="btn primary lg" style={{ width: "100%" }} onClick={save} disabled={busy}>
                  {busy ? <Spinner /> : <Icon name="check" />} Save as visit {(patient.visits || 0) + 1}</button>
              </>
            ) : <ResultPlaceholder />}
          </div>
        </div>
      )}

      {saved && (
        <div className="grid g-form mt-24">
          <ResultPanel result={saved} previous={last} title={`Saved as visit ${saved.visit_number}`} />
          <div className="card">
            <div className="note ok"><Icon name="check" /><div><b style={{ color: "var(--text)", fontWeight: 500 }}>Saved.</b> Visit {saved.visit_number} for <span className="mono">{saved.reference_id}</span> is recorded.</div></div>
            <div className="stack mt-24" style={{ gap: 12 }}>
              <button className="btn" onClick={report}><Icon name="download" /> Download PDF</button>
              <button className="btn" onClick={() => navigate(`/app/patients/${encodeURIComponent(saved.reference_id)}?visit=${saved.id}`)}><Icon name="chart" /> View history</button>
              <button className="btn ghost" onClick={reset}><Icon name="plus" /> Screen another patient</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
