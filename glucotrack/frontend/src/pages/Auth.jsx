import { useEffect, useState } from "react";
import { ErrorBox, Field, Spinner } from "../components/ui";
import { api } from "../lib/api";
import { useApp } from "../lib/context";
import { Link, navigate } from "../lib/router";

const DEMO = [
  ["admin@riverside.demo", "Administrator"],
  ["doctor@riverside.demo", "Doctor"],
  ["staff@riverside.demo", "Clinical staff"],
];

function Side() {
  return (
    <aside className="auth-side">
      <h2>Screening and follow-up for hospital staff</h2>
      <ul>
        <li>Patients are identified by reference ID only.</li>
        <li>Each hospital sees only its own records.</li>
        <li>Saved visits are fixed, and every action is logged.</li>
      </ul>
    </aside>
  );
}

export function Login() {
  const { startSession } = useApp();
  const [form, setForm] = useState({ email: "", password: "" });
  const [demo, setDemo] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  useEffect(() => { api("/health").then((h) => setDemo(!!h.demo)).catch(() => {}); }, []);

  const submit = async (e) => {
    e.preventDefault();
    if (!form.email || !form.password) { setError({ message: "Enter your email and password." }); return; }
    setBusy(true); setError(null);
    try {
      const data = await api("/auth/login", { method: "POST", body: form });
      startSession(data);
      navigate("/app");
    } catch (err) { setError(err); } finally { setBusy(false); }
  };

  return (
    <div className="auth-wrap">
      <Side />
      <main className="auth-main">
        <form className="auth-card" onSubmit={submit} noValidate>
          <h1>Sign in</h1>
          <p className="muted mt-8">Use your hospital account.</p>

          <div className="form-grid cols-2 mt-32">
            <Field label="Email" className="span-all" htmlFor="li-email">
              <input id="li-email" className="input" type="email" autoComplete="username" value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="name@hospital.org" />
            </Field>
            <Field label="Password" className="span-all" htmlFor="li-pw">
              <input id="li-pw" className="input" type="password" autoComplete="current-password" value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })} />
            </Field>
          </div>
          {error && <div className="mt-16"><ErrorBox error={error} /></div>}
          <div className="row mt-24">
            <button className="btn primary lg" type="submit" disabled={busy} style={{ minWidth: 120 }}>{busy ? <><Spinner /> Signing in</> : "Sign in"}</button>
          </div>
          <p className="small muted mt-16">No account yet? <Link to="/register">Register your hospital</Link></p>

          {demo && <div className="demo-box mt-32">
            <div><b style={{ color: "var(--text)", fontWeight: 500 }}>Demo accounts</b>. Password <span className="mono">GlucoDemo2026</span></div>
            <div className="row mt-12" style={{ gap: 16 }}>
              {DEMO.map(([email, role]) => (
                <button type="button" className="link-btn" key={email} onClick={() => setForm({ email, password: "GlucoDemo2026" })}>{role}</button>
              ))}
            </div>
          </div>}
        </form>
      </main>
    </div>
  );
}

export function Register() {
  const { startSession, toast } = useApp();
  const [form, setForm] = useState({ hospital_name: "", city: "", admin_name: "", email: "", password: "", confirm: "" });
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    const errs = {};
    if (form.hospital_name.trim().length < 2) errs.hospital_name = "Enter the hospital name.";
    if (form.admin_name.trim().length < 2) errs.admin_name = "Enter your full name.";
    if (!/^[^@\s]+@[^@\s]+\.[A-Za-z]{2,}$/.test(form.email.trim())) errs.email = "Enter a valid email address.";
    if (form.password.length < 10 || !/\d/.test(form.password) || !/[A-Za-z]/.test(form.password)) errs.password = "Use at least 10 characters, with letters and numbers.";
    if (form.password !== form.confirm) errs.confirm = "The passwords do not match.";
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setBusy(true); setError(null);
    try {
      const { confirm: _c, ...body } = form;
      const data = await api("/auth/register", { method: "POST", body });
      startSession(data);
      toast("success", "Hospital registered", `${data.user.hospital_name} is set up. You are its administrator.`);
      navigate("/app");
    } catch (err) { setErrors(err.fields || {}); setError(err); } finally { setBusy(false); }
  };

  return (
    <div className="auth-wrap">
      <Side />
      <main className="auth-main">
        <form className="auth-card" onSubmit={submit} noValidate>
          <h1>Register your hospital</h1>
          <p className="muted mt-8">You become the administrator. You can add staff accounts afterwards.</p>
          <div className="form-grid cols-2 mt-32">
            <Field label="Hospital name" error={errors.hospital_name} htmlFor="r-h"><input id="r-h" className="input" value={form.hospital_name} onChange={set("hospital_name")} placeholder="For example, City General Hospital" /></Field>
            <Field label="City" hint="Optional" htmlFor="r-c"><input id="r-c" className="input" value={form.city} onChange={set("city")} /></Field>
            <Field label="Your full name" error={errors.admin_name} htmlFor="r-n" className="span-all"><input id="r-n" className="input" value={form.admin_name} onChange={set("admin_name")} autoComplete="name" /></Field>
            <Field label="Work email" error={errors.email} htmlFor="r-e" className="span-all"><input id="r-e" className="input" type="email" value={form.email} onChange={set("email")} autoComplete="email" /></Field>
            <Field label="Password" error={errors.password} hint="At least 10 characters, with letters and numbers." htmlFor="r-p"><input id="r-p" className="input" type="password" value={form.password} onChange={set("password")} autoComplete="new-password" /></Field>
            <Field label="Confirm password" error={errors.confirm} htmlFor="r-p2"><input id="r-p2" className="input" type="password" value={form.confirm} onChange={set("confirm")} autoComplete="new-password" /></Field>
          </div>
          {error && <div className="mt-16"><ErrorBox error={error} /></div>}
          <div className="row mt-24">
            <button className="btn primary lg" type="submit" disabled={busy}>{busy ? <><Spinner /> Creating workspace</> : "Create workspace"}</button>
          </div>
          <p className="small muted mt-16">Already registered? <Link to="/login">Sign in</Link></p>
        </form>
      </main>
    </div>
  );
}
