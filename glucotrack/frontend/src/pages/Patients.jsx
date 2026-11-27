import { useCallback, useEffect, useState } from "react";
import { Badge, Change, Empty, ErrorBox, Field, Icon, Loading, Modal, Spinner } from "../components/ui";
import { api } from "../lib/api";
import { useApp } from "../lib/context";
import { fmtDate, pct, relative } from "../lib/format";
import { Link, navigate } from "../lib/router";

const PAGE = 25;

function RegisterPatientModal({ onClose, onCreated }) {
  const [form, setForm] = useState({ reference_id: "", sex: "unspecified", birth_year: "", notes: "" });
  const [errors, setErrors] = useState({});
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { api("/patients/next-reference").then((r) => setForm((f) => ({ ...f, reference_id: r.reference_id }))).catch(() => {}); }, []);
  const submit = async (e) => {
    e?.preventDefault();
    setBusy(true); setError(null);
    try {
      const p = await api("/patients", { method: "POST", body: { ...form, birth_year: form.birth_year ? Number(form.birth_year) : null } });
      onCreated(p);
    } catch (err) { setErrors(err.fields || {}); setError(err); } finally { setBusy(false); }
  };
  return (
    <Modal title="Register a patient" onClose={onClose} footer={<>
      <button className="btn ghost" onClick={onClose}>Cancel</button>
      <button className="btn primary" onClick={submit} disabled={busy}>{busy && <Spinner />} Register</button></>}>
      <form onSubmit={submit} noValidate>
        <p className="small muted" style={{ marginBottom: 20 }}>Use a reference ID only. Do not enter a name.</p>
        <div className="form-grid cols-2">
          <Field label="Reference ID" error={errors.reference_id} className="span-all" htmlFor="pm-ref"><input id="pm-ref" className="input mono" value={form.reference_id} onChange={(e) => setForm({ ...form, reference_id: e.target.value.toUpperCase() })} /></Field>
          <Field label="Sex" htmlFor="pm-sex"><select id="pm-sex" className="input" value={form.sex} onChange={(e) => setForm({ ...form, sex: e.target.value })}>
            <option value="unspecified">Not specified</option><option value="female">Female</option><option value="male">Male</option><option value="other">Other</option></select></Field>
          <Field label="Birth year" error={errors.birth_year} hint="Optional" htmlFor="pm-by"><input id="pm-by" className="input" type="number" value={form.birth_year} onChange={(e) => setForm({ ...form, birth_year: e.target.value })} /></Field>
        </div>
        {error && <div className="mt-16"><ErrorBox error={error} /></div>}
      </form>
    </Modal>
  );
}

export default function Patients() {
  const { toast } = useApp();
  const [q, setQ] = useState("");
  const [band, setBand] = useState("");
  const [page, setPage] = useState(0);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [adding, setAdding] = useState(false);
  const filtered = Boolean(q || band);

  const load = useCallback(async () => {
    setLoading(true); setError(null);
    try { setData(await api(`/patients?q=${encodeURIComponent(q)}&band=${band}&limit=${PAGE}&offset=${page * PAGE}`)); }
    catch (e) { setError(e); } finally { setLoading(false); }
  }, [q, band, page]);
  useEffect(() => { const t = setTimeout(load, 200); return () => clearTimeout(t); }, [load]);

  const pages = data ? Math.max(1, Math.ceil(data.total / PAGE)) : 1;

  return (
    <div className="container page">
      <div className="page-head">
        <div><h1>Patients</h1><p>Find a patient by reference ID, then open the history or add a visit.</p></div>
        <div className="row">
          <button className="btn" onClick={() => setAdding(true)}><Icon name="plus" /> Register patient</button>
          <Link to="/app/screen" className="btn primary"><Icon name="calc" /> Screen a patient</Link>
        </div>
      </div>

      <div className="row" style={{ marginBottom: 20 }}>
        <div className="input-wrap" style={{ width: 320, maxWidth: "100%" }}>
          <input className="input mono" placeholder="Reference ID" aria-label="Search by reference ID" value={q} onChange={(e) => { setQ(e.target.value); setPage(0); }} />
          <span className="suffix"><Icon name="search" /></span>
        </div>
        <div className="seg" aria-label="Filter by latest risk band">
          {[["", "All"], ["High", "High"], ["Moderate", "Moderate"], ["Low", "Low"], ["none", "Not screened"]].map(([v, l]) => (
            <button key={v} className={band === v ? "on" : ""} onClick={() => { setBand(v); setPage(0); }}>{l}</button>
          ))}
        </div>
        <span className="spacer" />
        {data && <span className="small muted">{data.total} patient{data.total === 1 ? "" : "s"}</span>}
      </div>

      {error && <ErrorBox error={error} retry={load} />}
      {!data && loading && <Loading text="Loading patients…" />}
      {data && (data.items.length === 0 ? (
        <div className="card"><Empty icon="users" title={filtered ? "No patients match" : "No patients yet"}
          text={filtered ? "Try another reference ID, or clear the filter." : "Register a patient, or screen one to create the first record."}
          action={filtered
            ? <button className="btn" onClick={() => { setQ(""); setBand(""); }}>Clear filters</button>
            : <Link to="/app/screen" className="btn primary">Screen a patient</Link>} /></div>
      ) : (
        <div className="table-wrap" style={{ opacity: loading ? 0.6 : 1, transition: "opacity .15s" }}>
          <table className="data">
            <thead><tr><th>Patient</th><th className="r">Visits</th><th>Last visit</th><th>Latest risk</th><th>Change</th><th className="r"><span className="sr-only">Actions</span></th></tr></thead>
            <tbody>
              {data.items.map((p) => (
                <tr key={p.id} className="clickable" onClick={() => navigate(`/app/patients/${encodeURIComponent(p.reference_id)}`)}>
                  <td className="id"><span className="mono">{p.reference_id}</span></td>
                  <td className="r num">{p.visits}</td>
                  <td>{p.last_assessed_at ? <span title={fmtDate(p.last_assessed_at)}>{relative(p.last_assessed_at)}</span> : <span className="faint">–</span>}</td>
                  <td>{p.last_risk_band ? <Badge band={p.last_risk_band}>{pct(p.last_probability)} {p.last_risk_band}</Badge> : <span className="faint">Not screened</span>}</td>
                  <td><Change value={p.change} /></td>
                  <td className="r nowrap" onClick={(e) => e.stopPropagation()}>
                    <Link className="btn sm" to={`/app/screen?ref=${encodeURIComponent(p.reference_id)}`}>Screen</Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ))}
      {data && pages > 1 && (
        <div className="row mt-16" style={{ justifyContent: "flex-end" }}>
          <button className="btn sm" disabled={page === 0} onClick={() => setPage(page - 1)}>Previous</button>
          <span className="small muted">Page {page + 1} of {pages}</span>
          <button className="btn sm" disabled={page + 1 >= pages} onClick={() => setPage(page + 1)}>Next</button>
        </div>
      )}
      {adding && <RegisterPatientModal onClose={() => setAdding(false)} onCreated={(p) => {
        setAdding(false); toast("success", "Patient registered", p.reference_id); navigate(`/app/patients/${encodeURIComponent(p.reference_id)}`);
      }} />}
    </div>
  );
}
