export const pct = (p, digits = 0) => (p == null ? "–" : `${(p * 100).toFixed(digits)}%`);

export const bandColor = (band) => ({ Low: "var(--low)", Moderate: "var(--mod)", High: "var(--high)" }[band] || "var(--muted)");

export const bandFor = (p) => (p < 0.3 ? "Low" : p < 0.5 ? "Moderate" : "High");

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function toDate(iso) { return iso ? new Date(iso) : null; }

export function fmtDate(iso) {
  const d = toDate(iso);
  return d ? `${String(d.getDate()).padStart(2, "0")} ${MONTHS[d.getMonth()]} ${d.getFullYear()}` : "–";
}

export function fmtDateTime(iso) {
  const d = toDate(iso);
  if (!d) return "–";
  return `${fmtDate(iso)}, ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

export function fmtDayMonth(d) { return `${d.getDate()} ${MONTHS[d.getMonth()]}`; }

export function fmtShortDate(d) { return `${MONTHS[d.getMonth()]} ${String(d.getFullYear()).slice(2)}`; }

export function fmtMonth(ym) { const [y, m] = ym.split("-"); return `${MONTHS[+m - 1]} ${y.slice(2)}`; }

export function relative(iso) {
  const d = toDate(iso);
  if (!d) return "–";
  const days = Math.round((Date.now() - d.getTime()) / 86400000);
  if (days <= 0) return "today";
  if (days === 1) return "yesterday";
  if (days < 31) return `${days} days ago`;
  const months = Math.round(days / 30.4);
  if (months < 12) return `${months} month${months > 1 ? "s" : ""} ago`;
  const y = (days / 365.25).toFixed(1);
  return `${y} years ago`;
}

export function num(v, digits) {
  if (v == null || Number.isNaN(v)) return "–";
  if (digits != null) return Number(v).toFixed(digits);
  return Math.abs(v) >= 100 ? String(Math.round(v)) : String(+Number(v).toFixed(3));
}

export function signed(v, digits = 1) {
  if (v == null) return "–";
  const s = Number(v).toFixed(digits);
  return v > 0 ? `+${s}` : s;
}

export const initials = (name = "") => name.replace(/^(Dr\.?|Nurse)\s+/i, "").split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase();

export const roleLabel = { admin: "Administrator", doctor: "Doctor", staff: "Clinical staff" };

/** Plain words for a factor's effect (log-odds contribution). */
export function effectWords(lo) {
  const a = Math.abs(lo);
  if (a < 0.15) return { text: "little effect", tone: "flat" };
  const size = a < 0.5 ? "slightly" : a < 1 ? "clearly" : "strongly";
  return lo > 0 ? { text: `${size} raises risk`, tone: "up" } : { text: `${size} lowers risk`, tone: "down" };
}
