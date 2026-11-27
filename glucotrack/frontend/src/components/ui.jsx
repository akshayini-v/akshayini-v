import { useEffect } from "react";
import { bandColor, pct, signed } from "../lib/format";

const PATHS = {
  logo: "M12 2.5c-3 4.2-6 7.6-6 11a6 6 0 0 0 12 0c0-3.4-3-6.8-6-11z M9 14.5h2l1-2 1.5 4 1-2H16",
  pulse: "M3 12h4l2-5 4 10 2-5h6",
  users: "M16 19v-1a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v1 M9 10a3 3 0 1 0 0-6 3 3 0 0 0 0 6z M22 19v-1a4 4 0 0 0-3-3.87 M16 4.13a3 3 0 0 1 0 5.75",
  chart: "M3 3v18h18 M7 15l4-4 3 3 5-6",
  file: "M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z M14 3v5h5 M9 13h6 M9 17h6",
  shield: "M12 3l8 3v6c0 4.5-3.4 8.3-8 9-4.6-.7-8-4.5-8-9V6z M9 12l2 2 4-4",
  lock: "M6 11h12v10H6z M8 11V7a4 4 0 0 1 8 0v4",
  plus: "M12 5v14 M5 12h14",
  search: "M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14z M21 21l-4.3-4.3",
  download: "M12 3v12 M7 10l5 5 5-5 M5 21h14",
  arrowRight: "M5 12h14 M13 6l6 6-6 6",
  alert: "M12 9v4 M12 17h.01 M10.3 3.9L1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z",
  info: "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z M12 16v-4 M12 8h.01",
  check: "M20 6L9 17l-5-5",
  clock: "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z M12 6v6l4 2",
  history: "M3 12a9 9 0 1 0 3-6.7L3 8 M3 3v5h5 M12 7v5l3 3",
  sun: "M12 17a5 5 0 1 0 0-10 5 5 0 0 0 0 10z M12 1v2 M12 21v2 M4.2 4.2l1.4 1.4 M18.4 18.4l1.4 1.4 M1 12h2 M21 12h2 M4.2 19.8l1.4-1.4 M18.4 5.6l1.4-1.4",
  moon: "M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z",
  logout: "M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4 M16 17l5-5-5-5 M21 12H9",
  database: "M12 8c4.4 0 8-1.3 8-3s-3.6-3-8-3-8 1.3-8 3 3.6 3 8 3z M4 5v14c0 1.7 3.6 3 8 3s8-1.3 8-3V5 M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3",
  layers: "M12 2l10 5-10 5L2 7z M2 17l10 5 10-5 M2 12l10 5 10-5",
  eye: "M1 12s4-8 11-8 11 8 11 8-4 8-11 8S1 12 1 12z M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z",
  x: "M18 6L6 18 M6 6l12 12",
  refresh: "M23 4v6h-6 M1 20v-6h6 M3.5 9a9 9 0 0 1 14.8-3.4L23 10 M1 14l4.6 4.4A9 9 0 0 0 20.5 15",
  calc: "M5 3h14v18H5z M8 7h8 M8 11h2 M14 11h2 M8 15h2 M14 15h2 M8 18h2 M14 18h2",
};

export function Icon({ name, size = 16, stroke = 1.8, ...rest }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={stroke}
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...rest}>
      {PATHS[name].split(" M").map((d, i) => <path key={i} d={i ? `M${d}` : d} />)}
    </svg>
  );
}

export const Spinner = ({ lg }) => <span className={`spinner${lg ? " lg" : ""}`} role="progressbar" aria-label="Loading" />;

export function Loading({ text = "Loading…" }) {
  return <div className="loading-block"><Spinner lg /><span>{text}</span></div>;
}

export function Empty({ icon = "info", title, text, action }) {
  return (
    <div className="empty">
      <div className="ico"><Icon name={icon} size={20} /></div>
      <h3>{title}</h3>
      {text && <p>{text}</p>}
      {action}
    </div>
  );
}

export function ErrorBox({ error, retry }) {
  if (!error) return null;
  return (
    <div className="form-error row" role="alert">
      <Icon name="alert" /> <span>{error.message || String(error)}</span>
      {retry && <button className="btn sm" style={{ marginLeft: "auto" }} onClick={retry}>Try again</button>}
    </div>
  );
}

export function Badge({ band, children }) {
  return <span className={`badge ${band || ""}`}>{band && <span className="dot" />}{children || band}</span>;
}

export function RiskBar({ p }) {
  if (p == null) return <span className="faint">Not screened</span>;
  const band = p < 0.3 ? "Low" : p < 0.5 ? "Moderate" : "High";
  return (
    <div className="riskbar">
      <div className="track"><div className="fill" style={{ width: `${Math.max(3, p * 100)}%`, background: bandColor(band) }} /></div>
      <b className="num">{pct(p)}</b>
    </div>
  );
}

/** Change in risk (probability difference), shown in percentage points. Up = worse (red). */
export function Change({ value, unit = "pts", invert = false, digits = 0 }) {
  if (value == null) return <span className="faint">–</span>;
  const v = unit === "pts" ? value * 100 : value;
  const flat = Math.abs(v) < (unit === "pts" ? 1 : 0.05);
  const worse = invert ? v < 0 : v > 0;
  const cls = flat ? "chg-flat" : worse ? "chg-up" : "chg-down";
  return <span className={`num ${cls}`}>{flat ? "±0" : signed(v, digits)} {unit}{!flat && (v > 0 ? " ↑" : " ↓")}</span>;
}

export function Modal({ title, children, footer, onClose, wide }) {
  useEffect(() => {
    const onKey = (e) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`modal${wide ? " wide" : ""}`} role="dialog" aria-modal="true" aria-label={title}>
        <div className="modal-head row"><h3>{title}</h3><span className="spacer" />
          <button className="btn ghost icon-btn sm" onClick={onClose} aria-label="Close"><Icon name="x" /></button></div>
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-foot">{footer}</div>}
      </div>
    </div>
  );
}

export function Field({ label, unit, error, hint, children, className = "", htmlFor }) {
  return (
    <div className={`field ${error ? "invalid" : ""} ${className}`}>
      {label && <label htmlFor={htmlFor}><span>{label}</span>{unit && <span className="unit">{unit}</span>}</label>}
      {children}
      {error ? <span className="err">{error}</span> : hint ? <span className="hint">{hint}</span> : null}
    </div>
  );
}

export function Disclaimer({ compact }) {
  return (
    <div className="note warn" role="note">
      <Icon name="alert" />
      <div>
        <b>Not a medical diagnosis.</b>{" "}
        {compact
          ? "This is a screening estimate from a statistical model. Diabetes can only be diagnosed with laboratory tests interpreted by a clinician."
          : "This percentage is a screening estimate from a logistic-regression model trained on the public Pima Indians Diabetes dataset (768 adult women of Pima heritage). It has not been clinically validated for other populations. Diabetes can only be diagnosed with laboratory tests (such as HbA1c or fasting glucose) interpreted by a qualified clinician. Do not start, stop or change any treatment based on this result."}
      </div>
    </div>
  );
}
