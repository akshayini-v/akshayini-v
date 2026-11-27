// The eight-factor form and the result panel, shared by the public check and the hospital workflow.
import { useState } from "react";
import { FIELDS, FIELD } from "../lib/fields";
import { effectWords, fmtDate, num, pct } from "../lib/format";
import { Gauge } from "./charts";
import { Badge, Change, Field, Icon } from "./ui";

export function FactorForm({ values, errors = {}, onChange, disabled, idPrefix = "f" }) {
  return (
    <div className="form-grid">
      {FIELDS.map((f) => (
        <Field key={f.key} label={f.short || f.label} error={errors[f.key]} htmlFor={`${idPrefix}-${f.key}`}>
          <div className="input-wrap" title={f.hint}>
            <input id={`${idPrefix}-${f.key}`} className="input has-suffix num" type="number" inputMode="decimal"
              min={f.min} max={f.max} step={f.step} placeholder={f.placeholder} value={values[f.key]} disabled={disabled}
              aria-invalid={!!errors[f.key]} aria-describedby={`${idPrefix}-${f.key}-h`}
              onChange={(e) => onChange({ ...values, [f.key]: e.target.value })} />
            <span className="suffix">{f.unit === "count" || f.unit === "score" ? "" : f.unit}</span>
          </div>
          <span id={`${idPrefix}-${f.key}-h`} className="sr-only">{f.hint}</span>
        </Field>
      ))}
    </div>
  );
}

const BAND_TEXT = { Low: "Low risk", Moderate: "Moderate risk", High: "High risk" };

export function ResultPanel({ result, previous, title = "Result", note = true }) {
  const [showAll, setShowAll] = useState(false);
  const values = result.factors || result._values || {};
  const shown = showAll ? result.contributions : result.contributions.filter((c) => Math.abs(c.log_odds) >= 0.15).slice(0, 3);
  return (
    <div className="card" aria-live="polite">
      <div className="card-head"><h2>{title}</h2><Badge band={result.risk_band}>{BAND_TEXT[result.risk_band]}</Badge></div>
      <div className="result-top">
        <Gauge p={result.probability} band={result.risk_band} />
        <p className="lede">{result.explanation}</p>
      </div>

      {previous && (
        <div className="compare mt-24">
          <span className="k">Since visit {previous.visit_number} ({fmtDate(previous.assessed_at)})</span>
          <span>Risk <span className="num">{pct(previous.probability)} → {pct(result.probability)}</span> <Change value={result.probability - previous.probability} /></span>
          <span>Glucose <span className="num">{num(previous.factors.glucose)} → {num(values.glucose)}</span></span>
          <span>BMI <span className="num">{num(previous.factors.bmi)} → {num(values.bmi)}</span></span>
        </div>
      )}

      <div className="divider" />
      <div className="row" style={{ justifyContent: "space-between", marginBottom: 4 }}>
        <span className="section-title">{showAll ? "All eight factors" : "Factors that moved the estimate"}</span>
        <button className="btn sm ghost" onClick={() => setShowAll(!showAll)}>{showAll ? "Show fewer" : "Show all eight"}</button>
      </div>
      {shown.length === 0 && <p className="small muted" style={{ padding: "12px 0" }}>No single factor stands out. All values are close to average.</p>}
      {shown.map((c) => {
        const e = effectWords(c.log_odds);
        return (
          <div className="effect" key={c.field}>
            <span>{FIELD[c.field].short || FIELD[c.field].label}<span className="val num">{num(c.value)}</span></span>
            <span className={`eff ${e.tone}`}>{e.tone === "up" ? "▲ " : e.tone === "down" ? "▼ " : ""}{e.text}</span>
          </div>
        );
      })}
      {result.warnings?.length > 0 && <div className="note mt-16"><Icon name="info" /><div>{result.warnings.join(" ")}</div></div>}
      {note && <p className="tiny faint mt-16">Screening estimate only. Not a diagnosis.</p>}
    </div>
  );
}

export function ResultPlaceholder() {
  return (
    <div className="card" style={{ minHeight: 320, display: "grid", placeItems: "center" }}>
      <div className="empty">
        <div className="ico"><Icon name="calc" size={18} /></div>
        <h3>The result appears here</h3>
        <p>Enter all eight values, then select Calculate.</p>
      </div>
    </div>
  );
}
