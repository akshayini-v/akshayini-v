// Interactive SVG charts (no external chart library needed).
import { useEffect, useMemo, useRef, useState } from "react";
import { fmtDate, fmtDayMonth, fmtMonth, fmtShortDate } from "../lib/format";

function useWidth() {
  const ref = useRef(null);
  const [w, setW] = useState(600);
  useEffect(() => {
    if (!ref.current) return;
    const ro = new ResizeObserver(([e]) => setW(Math.max(240, Math.floor(e.contentRect.width))));
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  return [ref, w];
}

function niceTicks(min, max, count = 5) {
  if (min === max) { min -= 1; max += 1; }
  const span = max - min;
  const step0 = span / count;
  const mag = 10 ** Math.floor(Math.log10(step0));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => span / s <= count) || 10 * mag;
  const lo = Math.floor(min / step) * step, hi = Math.ceil(max / step) * step;
  const ticks = [];
  for (let v = lo; v <= hi + step / 2; v += step) ticks.push(+v.toFixed(10));
  return { lo, hi, ticks };
}

/**
 * Time-series line chart.
 * points: [{ t: ISO date string, label?: string, [seriesKey]: number }]
 * series: [{ key, label, color, format: v => string }]
 * thresholds: [{ value, label, color }]  (horizontal reference lines)
 */
export function LineChart({ points, series, height = 260, yDomain, thresholds = [], selected, onSelect, yFormat = (v) => v, ariaLabel }) {
  const [ref, width] = useWidth();
  const [hover, setHover] = useState(null);
  const pad = { l: 46, r: 18, t: 16, b: 34 };
  const iw = width - pad.l - pad.r, ih = height - pad.t - pad.b;

  const geo = useMemo(() => {
    const ts = points.map((p) => new Date(p.t).getTime());
    let t0 = Math.min(...ts), t1 = Math.max(...ts);
    if (t0 === t1) { t0 -= 15 * 86400000; t1 += 15 * 86400000; }
    const vals = points.flatMap((p) => series.map((s) => p[s.key])).filter((v) => v != null);
    const [dmin, dmax] = yDomain || [Math.min(...vals, ...thresholds.map((t) => t.value)), Math.max(...vals, ...thresholds.map((t) => t.value))];
    const padv = yDomain ? 0 : (dmax - dmin) * 0.12 || 1;
    const { lo, hi, ticks } = niceTicks(dmin - padv, dmax + padv, 4);
    const lo2 = yDomain ? yDomain[0] : lo, hi2 = yDomain ? yDomain[1] : hi;
    const X = (t) => pad.l + ((t - t0) / (t1 - t0)) * iw;
    const Y = (v) => pad.t + (1 - (v - lo2) / (hi2 - lo2)) * ih;
    const yt = yDomain ? niceTicks(lo2, hi2, 4).ticks.filter((v) => v >= lo2 && v <= hi2) : ticks;
    // x ticks: up to 6 evenly spaced dates
    const n = Math.min(6, Math.max(2, Math.floor(iw / 110)));
    const short = t1 - t0 < 200 * 86400000;
    const lab = (t) => (short ? fmtDayMonth(new Date(t)) : fmtShortDate(new Date(t)));
    let xt = points.length === 1 ? [ts[0]] : Array.from({ length: n }, (_, i) => t0 + ((t1 - t0) * i) / (n - 1));
    const seen = new Set();
    xt = xt.filter((t) => { const l = lab(t); if (seen.has(l)) return false; seen.add(l); return true; });
    return { ts, X, Y, yt, xt, lab };
  }, [points, series, yDomain, thresholds, iw, ih, pad.l, pad.t]);

  if (!points.length) return null;

  const onMove = (e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * width;
    let best = 0, bd = Infinity;
    geo.ts.forEach((t, i) => { const d = Math.abs(geo.X(t) - x); if (d < bd) { bd = d; best = i; } });
    setHover(best);
  };
  const onKey = (e) => {
    if (!["ArrowLeft", "ArrowRight"].includes(e.key)) return;
    e.preventDefault();
    const cur = hover ?? (selected ?? points.length - 1);
    const next = Math.max(0, Math.min(points.length - 1, cur + (e.key === "ArrowRight" ? 1 : -1)));
    setHover(next);
  };

  const hi = hover;
  return (
    <div className="chart" ref={ref}>
      <svg viewBox={`0 0 ${width} ${height}`} height={height} role="img" aria-label={ariaLabel}
        tabIndex={0} onMouseMove={onMove} onMouseLeave={() => setHover(null)} onKeyDown={onKey}
        onBlur={() => setHover(null)} onClick={() => hi != null && onSelect?.(hi)} style={{ cursor: onSelect ? "pointer" : "default" }}>
        {geo.yt.map((v) => (
          <g key={v}>
            <line className="grid-line" x1={pad.l} x2={width - pad.r} y1={geo.Y(v)} y2={geo.Y(v)} />
            <text x={pad.l - 8} y={geo.Y(v) + 4} textAnchor="end">{yFormat(v)}</text>
          </g>
        ))}
        {geo.xt.map((t, i) => (
          <text key={i} x={geo.X(t)} y={height - 10} textAnchor={geo.xt.length === 1 ? "middle" : i === 0 ? "start" : i === geo.xt.length - 1 ? "end" : "middle"}>
            {geo.lab(t)}
          </text>
        ))}
        {thresholds.map((th) => (
          <g key={th.label}>
            <line x1={pad.l} x2={width - pad.r} y1={geo.Y(th.value)} y2={geo.Y(th.value)} stroke={th.color} strokeDasharray="4 4" strokeOpacity=".55" />
            <text x={width - pad.r} y={geo.Y(th.value) - 5} textAnchor="end" style={{ fill: th.color, opacity: 0.85 }}>{th.label}</text>
          </g>
        ))}
        {series.map((s) => {
          const pts = points.map((p, i) => [geo.X(geo.ts[i]), p[s.key]]).filter(([, v]) => v != null);
          const d = pts.map(([x, v], i) => `${i ? "L" : "M"}${x.toFixed(1)},${geo.Y(v).toFixed(1)}`).join("");
          const area = s.area && pts.length > 1
            ? `${d}L${pts[pts.length - 1][0].toFixed(1)},${pad.t + ih}L${pts[0][0].toFixed(1)},${pad.t + ih}Z` : null;
          return (
            <g key={s.key}>
              {area && <path d={area} fill={s.color} opacity=".08" />}
              <path d={d} fill="none" stroke={s.color} strokeWidth="2.2" strokeLinejoin="round" strokeLinecap="round" />
              {pts.map(([x, v], i) => {
                const active = i === hi || i === selected;
                return <circle key={i} cx={x} cy={geo.Y(v)} r={active ? 5.5 : 3.5} fill={active ? s.color : "var(--surface)"} stroke={s.color} strokeWidth="2" />;
              })}
            </g>
          );
        })}
        {hi != null && <line x1={geo.X(geo.ts[hi])} x2={geo.X(geo.ts[hi])} y1={pad.t} y2={pad.t + ih} stroke="var(--line-2)" />}
      </svg>
      {hi != null && (
        <div className="chart-tip" style={{ left: `${(geo.X(geo.ts[hi]) / width) * 100}%`, top: Math.min(...series.map((s) => points[hi][s.key] != null ? geo.Y(points[hi][s.key]) : ih)) }}>
          <b>{points[hi].label ? `${points[hi].label} · ` : ""}{fmtDate(points[hi].t)}</b>
          {series.map((s) => points[hi][s.key] != null && (
            <div key={s.key} className="s"><span className="sw" style={{ background: s.color }} />{s.label}: <strong>{s.format ? s.format(points[hi][s.key]) : points[hi][s.key]}</strong></div>
          ))}
          {onSelect && <div className="tiny faint" style={{ marginTop: 3 }}>Click to open this visit</div>}
        </div>
      )}
    </div>
  );
}

/** Vertical bar chart for monthly counts: data [{month: "2026-03", count}] */
export function MonthlyBars({ data, height = 220, color = "var(--accent)" }) {
  const [ref, width] = useWidth();
  const [hover, setHover] = useState(null);
  const pad = { l: 32, r: 8, t: 14, b: 30 };
  const iw = width - pad.l - pad.r, ih = height - pad.t - pad.b;
  const max = Math.max(4, ...data.map((d) => d.count));
  const { ticks, hi } = niceTicks(0, max, 4);
  const bw = iw / data.length;
  return (
    <div className="chart" ref={ref}>
      <svg viewBox={`0 0 ${width} ${height}`} height={height} role="img" aria-label="Screenings per month" onMouseLeave={() => setHover(null)}>
        {ticks.map((v) => (
          <g key={v}><line className="grid-line" x1={pad.l} x2={width - pad.r} y1={pad.t + ih - (v / hi) * ih} y2={pad.t + ih - (v / hi) * ih} />
            <text x={pad.l - 8} y={pad.t + ih - (v / hi) * ih + 4} textAnchor="end">{v}</text></g>
        ))}
        {data.map((d, i) => {
          const h = (d.count / hi) * ih;
          const x = pad.l + i * bw + bw * 0.2;
          return (
            <g key={d.month} onMouseEnter={() => setHover(i)}>
              <rect x={pad.l + i * bw} y={pad.t} width={bw} height={ih} fill="transparent" />
              <rect x={x} y={pad.t + ih - h} width={bw * 0.6} height={Math.max(h, d.count ? 2 : 0)} rx="3"
                fill={color} opacity={hover == null || hover === i ? 0.9 : 0.4} />
              {(i % Math.ceil(data.length / Math.max(3, Math.floor(iw / 52))) === 0 || i === data.length - 1) &&
                <text x={pad.l + i * bw + bw / 2} y={height - 10} textAnchor="middle">{fmtMonth(d.month)}</text>}
            </g>
          );
        })}
      </svg>
      {hover != null && (
        <div className="chart-tip" style={{ left: `${((pad.l + hover * bw + bw / 2) / width) * 100}%`, top: pad.t + ih - (data[hover].count / hi) * ih }}>
          <b>{fmtMonth(data[hover].month)}</b>{data[hover].count} screening{data[hover].count === 1 ? "" : "s"}
        </div>
      )}
    </div>
  );
}

/** Horizontal stacked bar of risk bands: counts {Low, Moderate, High} */
export function BandBar({ counts }) {
  const total = (counts.Low || 0) + (counts.Moderate || 0) + (counts.High || 0);
  const items = [["Low", "var(--low)"], ["Moderate", "var(--mod)"], ["High", "var(--high)"]];
  return (
    <div>
      <div style={{ display: "flex", height: 14, borderRadius: 99, overflow: "hidden", background: "var(--surface-3)" }} role="img"
        aria-label={items.map(([k]) => `${k}: ${counts[k] || 0}`).join(", ")}>
        {total > 0 && items.map(([k, c]) => counts[k] ? <div key={k} title={`${k}: ${counts[k]}`} style={{ width: `${(counts[k] / total) * 100}%`, background: c }} /> : null)}
      </div>
      <div className="grid g-3 mt-16" style={{ gap: 10 }}>
        {items.map(([k, c]) => (
          <div key={k}>
            <div className="small muted row" style={{ gap: 6 }}><span style={{ width: 8, height: 8, borderRadius: 2, background: c, display: "inline-block" }} />{k}</div>
            <div style={{ fontSize: 22, fontWeight: 500 }} className="num">{counts[k] || 0}</div>
            <div className="tiny faint">{total ? Math.round(((counts[k] || 0) / total) * 100) : 0}% of patients</div>
          </div>
        ))}
      </div>
    </div>
  );
}

/** Semicircle gauge for one probability. */
export function Gauge({ p, band }) {
  const color = { Low: "var(--low)", Moderate: "var(--mod)", High: "var(--high)" }[band] || "var(--accent)";
  const len = Math.PI * 80;
  return (
    <div className="gauge" aria-label={`Estimated risk ${Math.round(p * 100)} percent, ${band}`}>
      <svg viewBox="0 0 200 112" width="190">
        <path d="M20 100 A80 80 0 0 1 180 100" fill="none" stroke="var(--surface-3)" strokeWidth="14" strokeLinecap="round" />
        <path d="M20 100 A80 80 0 0 1 180 100" fill="none" stroke={color} strokeWidth="14" strokeLinecap="round"
          strokeDasharray={`${Math.max(0.01, p) * len} ${len}`} style={{ transition: "stroke-dasharray .6s ease" }} />
        {[0.3, 0.5].map((t) => {
          const a = Math.PI * (1 - t);
          return <line key={t} x1={100 + 66 * Math.cos(a)} y1={100 - 66 * Math.sin(a)} x2={100 + 94 * Math.cos(a)} y2={100 - 94 * Math.sin(a)} stroke="var(--bg)" strokeWidth="2.5" />;
        })}
      </svg>
      <div className="pct" style={{ color }}>{Math.round(p * 100)}%</div>
      <div className="cap">estimated risk</div>
    </div>
  );
}
