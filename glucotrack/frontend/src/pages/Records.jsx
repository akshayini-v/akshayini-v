// All saved screenings, with filters and PDF report download.
import { useCallback, useEffect, useState } from "react";
import { Badge, Empty, ErrorBox, Icon, Loading, Spinner } from "../components/ui";
import { api, downloadReport } from "../lib/api";
import { useApp } from "../lib/context";
import { fmtDate, pct } from "../lib/format";
import { Link } from "../lib/router";

const PAGE = 30;

export default function Records() {
  const { toast } = useApp();
  const [q, setQ] = useState("");
  const [band, setBand] = useState("");
  const [page, setPage] = useState(0);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [dl, setDl] = useState(null);
  const filtered = Boolean(q || band);

  const load = useCallback(async () => {
    setLoading(true); setError(null);
    try { setData(await api(`/assessments?q=${encodeURIComponent(q)}&band=${band}&limit=${PAGE}&offset=${page * PAGE}`)); }
    catch (e) { setError(e); } finally { setLoading(false); }
  }, [q, band, page]);
  useEffect(() => { const t = setTimeout(load, 200); return () => clearTimeout(t); }, [load]);

  const report = async (a) => {
    setDl(a.id);
    try { const n = await downloadReport(a.id); toast("success", "Report downloaded", n); }
    catch (e) { toast("error", "Could not create the report", e.message); } finally { setDl(null); }
  };
  const pages = data ? Math.max(1, Math.ceil(data.total / PAGE)) : 1;

  return (
    <div className="container page">
      <div className="page-head">
        <div><h1>Reports</h1><p>Every saved screening. Download a PDF for any visit.</p></div>
        <Link to="/app/screen" className="btn primary"><Icon name="plus" /> Screen a patient</Link>
      </div>
      <div className="row" style={{ marginBottom: 20 }}>
        <div className="input-wrap" style={{ width: 320, maxWidth: "100%" }}>
          <input className="input mono" placeholder="Reference ID" aria-label="Search by reference ID" value={q} onChange={(e) => { setQ(e.target.value); setPage(0); }} />
          <span className="suffix"><Icon name="search" /></span>
        </div>
        <div className="seg" aria-label="Filter by risk band">
          {[["", "All"], ["High", "High"], ["Moderate", "Moderate"], ["Low", "Low"]].map(([v, l]) => <button key={v} className={band === v ? "on" : ""} onClick={() => { setBand(v); setPage(0); }}>{l}</button>)}
        </div>
        <span className="spacer" />
        {data && <span className="small muted">{data.total} screening{data.total === 1 ? "" : "s"}</span>}
      </div>
      {error && <ErrorBox error={error} retry={load} />}
      {!data && loading && <Loading text="Loading reports…" />}
      {data && (data.items.length === 0 ? (
        <div className="card"><Empty icon="file" title="No screenings found" text={filtered ? "No screenings match these filters." : "Saved screenings appear here."}
          action={filtered ? <button className="btn" onClick={() => { setQ(""); setBand(""); }}>Clear filters</button> : <Link className="btn primary" to="/app/screen">Screen a patient</Link>} /></div>
      ) : (
        <div className="table-wrap" style={{ opacity: loading ? 0.6 : 1, transition: "opacity .15s" }}>
          <table className="data">
            <thead><tr><th>Patient</th><th>Visit date</th><th>Risk</th><th>Recorded by</th><th className="r"><span className="sr-only">Actions</span></th></tr></thead>
            <tbody>
              {data.items.map((a) => (
                <tr key={a.id}>
                  <td className="id"><Link className="mono" to={`/app/patients/${encodeURIComponent(a.reference_id)}?visit=${a.id}`}>{a.reference_id}</Link></td>
                  <td className="nowrap">{fmtDate(a.assessed_at)}</td>
                  <td><Badge band={a.risk_band}>{pct(a.probability)} {a.risk_band}</Badge></td>
                  <td className="muted nowrap">{a.created_by_name || "–"}</td>
                  <td className="r nowrap">
                    <button className="btn sm" onClick={() => report(a)} disabled={dl === a.id}>{dl === a.id ? <Spinner /> : <Icon name="download" size={14} />} PDF</button>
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
    </div>
  );
}
