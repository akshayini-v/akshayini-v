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
        <Link to="/app/screen" className="btn primary lg"><Icon name="plus" /> New screening</Link>
      </div>
      {error && <ErrorBox error={error} retry={load} />}
      {!data && !error && <Loading />}
      {s && (s.patients === 0 ? (
        <div className="card"><Empty icon="users" title="No patients yet" text="Start with the first screening. Each patient's history will build up over time."
          action={<Link to="/app/screen" className="btn primary"><Icon name="plus" /> Start first screening</Link>} /></div>
      ) : (
        <>
          <div className="grid g-3">
            <div className="card kpi"><span className="label">Patients</span><span className="value">{s.patients}</span></div>
            <div className="card kpi"><span className="label">Screenings in last 30 days</span><span className="value">{s.assessments_last_30_days}</span></div>
            <div className="card kpi"><span className="label">Patients at high risk now</span><span className="value" style={{ color: "var(--high)" }}>{s.latest_band_counts.High}</span></div>
          </div>

          <div className="grid g-main mt-16">
            <div className="card" style={{ padding: 0 }}>
              <div className="card-head" style={{ padding: "18px 20px 0" }}><h3>Recent screenings</h3><Link to="/app/records" className="btn sm ghost">See all</Link></div>
              <table className="data">
                <thead><tr><th>Patient</th><th>Date</th><th>Risk</th><th>Recorded by</th></tr></thead>
                <tbody>
                  {data.recent.map((a) => (
                    <tr key={a.id} className="clickable" onClick={() => open(a.reference_id, a.id)}>
                      <td className="mono">{a.reference_id}</td>
                      <td title={fmtDate(a.assessed_at)}>{relative(a.assessed_at)}</td>
                      <td><Badge band={a.risk_band}>{pct(a.probability)}</Badge></td>
                      <td className="muted small">{a.created_by_name}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="grid" style={{ gap: 16, alignContent: "start" }}>
              <div className="card">
                <div className="card-head"><h3>Needs attention</h3></div>
                {data.high.length === 0 && s.rising.length === 0 ? <p className="small muted">No high-risk or rising patients. 🎉</p> : (
                  <div className="grid" style={{ gap: 2 }}>
                    {data.high.map((p) => (
                      <button key={p.reference_id} className="list-row" onClick={() => open(p.reference_id)}>
                        <span className="mono">{p.reference_id}</span><Badge band="High">{pct(p.last_probability)}</Badge>
                      </button>
                    ))}
                    {s.rising.filter((r) => r.risk_band !== "High").map((r) => (
                      <button key={r.reference_id} className="list-row" onClick={() => open(r.reference_id)}>
                        <span className="mono">{r.reference_id}</span><span className="small">rising <Change value={r.change} /></span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
              <div className="card">
                <div className="card-head"><h3>Risk across patients</h3></div>
                <BandBar counts={s.latest_band_counts} />
              </div>
            </div>
          </div>
        </>
      ))}
    </div>
  );
}
