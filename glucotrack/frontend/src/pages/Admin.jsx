// Administrator pages: team (staff accounts) and audit log.
import { useCallback, useEffect, useState } from "react";
import { Badge, Empty, ErrorBox, Field, Icon, Loading, Modal, Spinner } from "../components/ui";
import { api } from "../lib/api";
import { useApp } from "../lib/context";
import { fmtDateTime, relative, roleLabel } from "../lib/format";

const ROLE_HINT = {
  admin: "Manages staff accounts and the audit log. Can also screen patients.",
  doctor: "Screens patients, views history and downloads reports.",
  staff: "Screens patients, views history and downloads reports.",
};

function AddUserModal({ onClose, onCreated }) {
  const [form, setForm] = useState({ full_name: "", email: "", role: "doctor", password: "" });
  const [errors, setErrors] = useState({});
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e?.preventDefault();
    setBusy(true); setError(null);
    try { onCreated(await api("/users", { method: "POST", body: form })); }
    catch (err) { setErrors(err.fields || {}); setError(err); } finally { setBusy(false); }
  };
  return (
    <Modal title="Add a staff account" onClose={onClose} footer={<>
      <button className="btn ghost" onClick={onClose}>Cancel</button>
      <button className="btn primary" onClick={submit} disabled={busy}>{busy && <Spinner />} Create account</button></>}>
      <form onSubmit={submit} noValidate className="form-grid cols-2">
        <Field label="Full name" error={errors.full_name} htmlFor="au-n"><input id="au-n" className="input" value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} /></Field>
        <Field label="Email" error={errors.email} htmlFor="au-e"><input id="au-e" className="input" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></Field>
        <Field label="Role" htmlFor="au-r" className="span-all" hint={ROLE_HINT[form.role]}>
          <select id="au-r" className="input" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>
            <option value="doctor">Doctor</option><option value="staff">Clinical staff</option><option value="admin">Administrator</option></select>
        </Field>
        <Field label="Temporary password" error={errors.password} className="span-all" hint="At least 10 characters, with letters and numbers. Share it in person or through a secure channel." htmlFor="au-p">
          <input id="au-p" className="input" type="text" autoComplete="off" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} /></Field>
        {error && <div className="span-all"><ErrorBox error={error} /></div>}
      </form>
    </Modal>
  );
}

export function Team() {
  const { user, toast, confirm } = useApp();
  const [users, setUsers] = useState(null);
  const [error, setError] = useState(null);
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState(null);

  const load = useCallback(() => { setError(null); api("/users").then(setUsers).catch(setError); }, []);
  useEffect(() => { load(); }, [load]);

  const update = async (u, patch, verb) => {
    const ok = await confirm({
      title: `${verb} ${u.full_name}?`,
      message: patch.is_active === false ? "They are signed out now and cannot sign in. Their past screenings stay in the records." :
        patch.is_active === true ? "They can sign in again." : `Their role changes to ${roleLabel[patch.role]}.`,
      confirmLabel: verb, danger: patch.is_active === false,
    });
    if (!ok) return;
    setBusy(u.id);
    try { await api(`/users/${u.id}`, { method: "PATCH", body: patch }); toast("success", "Account updated", u.full_name); load(); }
    catch (e) { toast("error", "Could not update the account", e.message); } finally { setBusy(null); }
  };

  return (
    <div className="container page">
      <div className="page-head">
        <div><h1>Team</h1><p>Administrators manage staff accounts. Doctors and clinical staff screen patients and download reports.</p></div>
        <button className="btn primary" onClick={() => setAdding(true)}><Icon name="plus" /> Add account</button>
      </div>
      {error && <ErrorBox error={error} retry={load} />}
      {!users && !error && <Loading />}
      {users && (
        <div className="table-wrap">
          <table className="data">
            <thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Status</th><th>Last sign-in</th><th className="r"><span className="sr-only">Actions</span></th></tr></thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id}>
                  <td><span>{u.full_name}</span>{u.id === user.id && <span className="badge accent" style={{ marginLeft: 10 }}>You</span>}</td>
                  <td className="muted">{u.email}</td>
                  <td>
                    <select className="input" style={{ height: 32, width: 160 }} value={u.role} disabled={u.id === user.id || busy === u.id} aria-label={`Role for ${u.full_name}`}
                      onChange={(e) => update(u, { role: e.target.value }, "Change role")}>
                      <option value="admin">Administrator</option><option value="doctor">Doctor</option><option value="staff">Clinical staff</option>
                    </select>
                  </td>
                  <td>{u.is_active ? <Badge band="Low">Active</Badge> : <Badge>Deactivated</Badge>}</td>
                  <td className="muted">{u.last_login_at ? relative(u.last_login_at) : "Never"}</td>
                  <td className="r nowrap">
                    {u.id !== user.id && (u.is_active
                      ? <button className="btn sm danger" disabled={busy === u.id} onClick={() => update(u, { is_active: false }, "Deactivate")}>Deactivate</button>
                      : <button className="btn sm" disabled={busy === u.id} onClick={() => update(u, { is_active: true }, "Reactivate")}>Reactivate</button>)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {adding && <AddUserModal onClose={() => setAdding(false)} onCreated={(u) => { setAdding(false); toast("success", "Account created", `${u.full_name}, ${roleLabel[u.role]}`); load(); }} />}
    </div>
  );
}

const ACTION_LABEL = {
  "auth.login": "Signed in", "auth.logout": "Signed out", "auth.login_failed": "Failed sign-in", "hospital.register": "Hospital registered",
  "user.create": "Staff account created", "user.update": "Staff account changed", "patient.create": "Patient created", "patient.view": "Patient record opened",
  "assessment.create": "Screening saved", "report.generate": "PDF report created", "system.seed": "Demo data created",
};

export function Audit() {
  const [action, setAction] = useState("");
  const [page, setPage] = useState(0);
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const PAGE = 50;
  const load = useCallback(() => {
    setError(null);
    api(`/audit-logs?limit=${PAGE}&offset=${page * PAGE}&action=${encodeURIComponent(action)}`).then(setData).catch(setError);
  }, [action, page]);
  useEffect(() => { load(); }, [load]);
  const pages = data ? Math.max(1, Math.ceil(data.total / PAGE)) : 1;

  return (
    <div className="container page">
      <div className="page-head">
        <div><h1>Audit log</h1><p>A record of sign-ins, screenings and account changes. Entries cannot be edited.</p></div>
        <div className="row">
          <select className="input" style={{ width: 240 }} value={action} onChange={(e) => { setAction(e.target.value); setPage(0); }} aria-label="Filter by action">
            <option value="">All actions</option>
            {(data?.actions || []).map((a) => <option key={a} value={a}>{ACTION_LABEL[a] || a}</option>)}
          </select>
          <button className="btn" onClick={load}><Icon name="refresh" /> Refresh</button>
        </div>
      </div>
      {error && <ErrorBox error={error} retry={load} />}
      {!data && !error && <Loading />}
      {data && (data.items.length === 0 ? <div className="card"><Empty icon="shield" title="No entries" text="Nothing matches this filter." /></div> : (
        <div className="table-wrap">
          <table className="data">
            <thead><tr><th>Time</th><th>Action</th><th>User</th><th>Record</th></tr></thead>
            <tbody>
              {data.items.map((l) => (
                <tr key={l.id}>
                  <td className="nowrap num">{fmtDateTime(l.ts)}</td>
                  <td className="nowrap"><span className={`badge ${l.action === "auth.login_failed" ? "High" : ""}`}>{ACTION_LABEL[l.action] || l.action}</span></td>
                  <td className="muted">{l.user_email || "System"}</td>
                  <td className="mono">{l.entity ? `${l.entity} ${l.entity_id ?? ""}` : "–"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ))}
      {data && pages > 1 && (
        <div className="row mt-16" style={{ justifyContent: "flex-end" }}>
          <button className="btn sm" disabled={page === 0} onClick={() => setPage(page - 1)}>Newer</button>
          <span className="small muted">Page {page + 1} of {pages}</span>
          <button className="btn sm" disabled={page + 1 >= pages} onClick={() => setPage(page + 1)}>Older</button>
        </div>
      )}
    </div>
  );
}
