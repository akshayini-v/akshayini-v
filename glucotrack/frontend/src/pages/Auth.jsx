import { useEffect, useState } from "react";
import { ErrorBox, Field, Icon, Spinner } from "../components/ui";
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
      <span className="eyebrow" style={{ alignSelf: "flex-start" }}><Icon name="shield" size={14} /> For hospital staff</span>
      <h2 style={{ fontSize: 28, lineHeight: 1.15 }}>Screen patients and follow them over time.</h2>
    </aside>
  );
}

export function Login() {
  const { startSession } = useApp();
  const [form, setForm] = useState({ email: "", password: "" });
  const [demo, setDemo] = useState(false);
  useEffect(() => { api("/health").then((h) => setDemo(!!h.demo)).catch(() => {}); }, []);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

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
          <h1 style={{ fontSize: 24 }}>Hospital login</h1>

          <div className="form-grid cols-2 mt-24">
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
            <button className="btn primary lg" type="submit" disabled={busy} style={{ minWidth: 140 }}>{busy ? <><Spinner /> Signing in…</> : "Sign in"}</button>
            <span className="muted small">New hospital? <Link to="/register">Register here</Link></span>
          </div>
          {demo && <div className="demo-box mt-24">
            <b>Demo accounts</b> (password <span className="mono">GlucoDemo2026</span>)
            <div className="row mt-8" style={{ gap: 14 }}>
              {DEMO.map(([email, role]) => (
                <button type="button" key={email} onClick={() => setForm({ email, password: "GlucoDemo2026" })}>{role}</button>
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
    if (form.password.length < 10 || !/\d/.test(form.password) || !/[A-Za-z]/.test(form.password)) errs.password = "At least 10 characters, with letters and numbers.";
    if (form.password !== form.confirm) errs.confirm = "Passwords do not match.";
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setBusy(true); setError(null);
    try {
      const { confirm: _c, ...body } = form;
      const data = await api("/auth/register", { method: "POST", body });
      startSession(data);
      toast("success", "Hospital registered", `${data.user.hospital_name} is ready. You are its administrator.`);
      navigate("/app");
    } catch (err) { setErrors(err.fields || {}); setError(err); } finally { setBusy(false); }
  };

  return (
    <div className="auth-wrap">
      <Side />
      <main className="auth-main">
        <form className="auth-card" onSubmit={submit} noValidate>
          <h1 style={{ fontSize: 24 }}>Register your hospital</h1>
          <p className="muted mt-8">You will be the administrator and can add staff later.</p>
          <div className="form-grid cols-2 mt-24">
            <Field label="Hospital name" error={errors.hospital_name} htmlFor="r-h"><input id="r-h" className="input" value={form.hospital_name} onChange={set("hospital_name")} placeholder="e.g. City General Hospital" /></Field>
            <Field label="City" hint="Optional" htmlFor="r-c"><input id="r-c" className="input" value={form.city} onChange={set("city")} /></Field>
            <Field label="Your full name" error={errors.admin_name} htmlFor="r-n"><input id="r-n" className="input" value={form.admin_name} onChange={set("admin_name")} autoComplete="name" /></Field>
            <Field label="Work email" error={errors.email} htmlFor="r-e"><input id="r-e" className="input" type="email" value={form.email} onChange={set("email")} autoComplete="email" /></Field>
            <Field label="Password" error={errors.password} hint="At least 10 characters, with letters and numbers." htmlFor="r-p"><input id="r-p" className="input" type="password" value={form.password} onChange={set("password")} autoComplete="new-password" /></Field>
            <Field label="Confirm password" error={errors.confirm} htmlFor="r-p2"><input id="r-p2" className="input" type="password" value={form.confirm} onChange={set("confirm")} autoComplete="new-password" /></Field>
          </div>
          {error && <div className="mt-16"><ErrorBox error={error} /></div>}
          <div className="row mt-24">
            <button className="btn primary lg" type="submit" disabled={busy}>{busy ? <><Spinner /> Creating workspace…</> : "Create hospital workspace"}</button>
            <span className="muted small">Already registered? <Link to="/login">Sign in</Link></span>
          </div>
        </form>
      </main>
    </div>
  );
}
