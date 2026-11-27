import { useCallback, useEffect, useState } from "react";
import { BandBar } from "../components/charts";
import { Badge, Change, Empty, ErrorBox, Icon, Loading } from "../components/ui";
import { api } from "../lib/api";
import { useApp } from "../lib/context";
import { fmtDate, pct, relative } from "../lib/format";
import { Link, navigate } from "../lib/router";

const open = (ref, id) => navigate(`/app/patients/${encodeURIComponent(ref)}${id ? `?visit=${id}` : ""}`);

export default function Dashboard() {
  const { user } = useApp();
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const [summary, recent, high] = await Promise.all([
        api("/dashboard/summary"), api("/assessments?limit=6"), api("/patients?band=High&limit=6")]);
      setData({ summary, recent: recent.items, high: high.items });
    } catch (e) { setError(e); }
  }, []);
  useEffect(() => { load(); }, [load]);
  const s = data?.summary;

  return (
    <div className="container page">
      <div className="page-head">
        <div><h1>Dashboard</h1><p>{user.hospital_name}</p></div>
        <Link to="/app/screen" className="btn primary"><Icon name="plus" /> Screen a patient</Link>
      </div>
      {error && <ErrorBox error={error} retry={load} />}
      {!data && !error && <Loading />}
      {s && (s.patients === 0 ? (
        <div className="card"><Empty icon="users" title="No patients yet" text="Start with a first screening. Each visit will appear here as it is saved."
          action={<Link to="/app/screen" className="btn primary"><Icon name="plus" /> Screen a patient</Link>} /></div>
      ) : (
        <>
          <div className="stat-strip">
            <div className="stat"><span className="label">Patients</span><span className="value">{s.patients}</span></div>
            <div className="stat"><span className="label">Screenings in the last 30 days</span><span className="value">{s.assessments_last_30_days}</span></div>
            <div className="stat"><span className="label">High risk at the latest visit</span><span className="value high">{s.latest_band_counts.High}</span></div>
          </div>

          <div className="grid g-main mt-24">
            <div className="table-wrap">
              <div className="card-head" style={{ padding: "20px 24px 0", margin: 0 }}>
                <h2>Latest screenings</h2>
                <Link to="/app/records" className="small">All reports</Link>
              </div>
              <table className="data" style={{ marginTop: 16 }}>
                <thead><tr><th>Patient</th><th>Visit</th><th>Risk</th><th>Recorded by</th></tr></thead>
                <tbody>
                  {data.recent.map((a) => (
                    <tr key={a.id} className="clickable" onClick={() => open(a.reference_id, a.id)}>
                      <td className="id"><span className="mono">{a.reference_id}</span></td>
                      <td title={fmtDate(a.assessed_at)}>{relative(a.assessed_at)}</td>
                      <td><Badge band={a.risk_band}>{pct(a.probability)} {a.risk_band}</Badge></td>
                      <td className="muted">{a.created_by_name}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="stack">
              <div className="card">
                <div className="card-head"><h2>Needs attention</h2></div>
                {data.high.length === 0 && s.rising.length === 0 ? <p className="small muted">No patients are high risk or rising.</p> : (
                  <div>
                    {data.high.map((p) => (
                      <button key={p.reference_id} className="list-row" onClick={() => open(p.reference_id)}>
                        <span className="mono">{p.reference_id}</span><Badge band="High">{pct(p.last_probability)}</Badge>
                      </button>
                    ))}
                    {s.rising.filter((r) => r.risk_band !== "High").map((r) => (
                      <button key={r.reference_id} className="list-row" onClick={() => open(r.reference_id)}>
                        <span className="mono">{r.reference_id}</span>
                        <span className="small muted">Rising <Change value={r.change} /></span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
              <div className="card">
                <div className="card-head"><h2>Latest risk bands</h2></div>
                <BandBar counts={s.latest_band_counts} />
              </div>
            </div>
          </div>
        </>
      ))}
    </div>
  );
}
