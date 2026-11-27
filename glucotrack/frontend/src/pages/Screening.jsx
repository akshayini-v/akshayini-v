// Public screening portal: calculates a risk estimate. Nothing is stored.
import { useState } from "react";
import { FactorForm, ResultPanel, ResultPlaceholder } from "../components/screening";
import { Disclaimer, ErrorBox, Icon, Spinner } from "../components/ui";
import { api } from "../lib/api";
import { EMPTY, EXAMPLES, toNumbers, validateFactors } from "../lib/fields";

export default function Screening() {
  const [values, setValues] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const calculate = async (e) => {
    e.preventDefault();
    const errs = validateFactors(values);
    setErrors(errs);
    if (Object.keys(errs).length) { setError({ message: "Complete all eight measurements to get an estimate." }); return; }
    setBusy(true); setError(null);
    try { setResult(await api("/screening/assess", { method: "POST", body: toNumbers(values) })); }
    catch (err) { setErrors(err.fields || {}); setError(err); setResult(null); }
    finally { setBusy(false); }
  };

  const example = () => {
    setValues(Object.fromEntries(Object.entries(EXAMPLES.typical.values).map(([k, v]) => [k, String(v)])));
    setErrors({}); setError(null);
  };
  const clear = () => { setValues(EMPTY); setErrors({}); setResult(null); setError(null); };

  return (
    <div className="container page">
      <div className="page-head">
        <div><h1>Check your risk</h1><p>Enter eight measurements to get an estimate. Nothing you enter here is stored.</p></div>
      </div>
      <div className="grid g-form">
        <form className="card" onSubmit={calculate} noValidate>
          <div className="card-head"><h2>Your measurements</h2><button type="button" className="btn sm ghost" onClick={example}>Use example values</button></div>
          <FactorForm values={values} errors={errors} onChange={setValues} disabled={busy} idPrefix="pub" />
          {error && <div className="mt-16"><ErrorBox error={error} /></div>}
          <div className="row mt-24">
            <button className="btn primary lg" type="submit" disabled={busy}>{busy ? <><Spinner /> Calculating</> : <><Icon name="calc" /> Calculate</>}</button>
            <button className="btn lg ghost" type="button" onClick={clear} disabled={busy}>Clear</button>
          </div>
        </form>
        {result ? <ResultPanel result={result} note={false} title="Your estimate" /> : <ResultPlaceholder />}
      </div>
      <div className="mt-24"><Disclaimer /></div>
    </div>
  );
}
