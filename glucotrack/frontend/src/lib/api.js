// Small fetch wrapper for the GlucoTrack API.
// The access token is kept in sessionStorage, so it is cleared when the browser tab is closed.

const TOKEN_KEY = "glucotrack.token";
let onUnauthorized = null;

export const tokenStore = {
  get: () => { try { return sessionStorage.getItem(TOKEN_KEY); } catch { return null; } },
  set: (t) => { try { sessionStorage.setItem(TOKEN_KEY, t); } catch { /* storage unavailable */ } },
  clear: () => { try { sessionStorage.removeItem(TOKEN_KEY); } catch { /* storage unavailable */ } },
};

export function setUnauthorizedHandler(fn) { onUnauthorized = fn; }

export class ApiError extends Error {
  constructor(status, message, fields = {}) {
    super(message);
    this.status = status;
    this.fields = fields;
  }
}

export async function api(path, { method = "GET", body, raw = false } = {}) {
  const headers = {};
  if (body !== undefined) headers["Content-Type"] = "application/json";
  const token = tokenStore.get();
  if (token) headers.Authorization = `Bearer ${token}`;

  let res;
  try {
    res = await fetch(`/api${path}`, { method, headers, body: body !== undefined ? JSON.stringify(body) : undefined });
  } catch {
    throw new ApiError(0, "Cannot reach the GlucoTrack server. Check that the backend is running and try again.");
  }
  if (raw && res.ok) return res;

  const isJson = (res.headers.get("content-type") || "").includes("application/json");
  const data = isJson ? await res.json().catch(() => null) : null;
  if (!res.ok) {
    const fields = { ...(data?.fields || {}) };
    let message = typeof data?.detail === "string" ? data.detail : `Request failed (error ${res.status}).`;
    if (Array.isArray(data?.detail)) {
      message = "Please check the highlighted fields.";
      data.detail.forEach((e) => { const k = e.loc?.[e.loc.length - 1]; if (k) fields[k] = e.msg; });
    }
    if (res.status === 401 && token && onUnauthorized) onUnauthorized(message);
    throw new ApiError(res.status, message, fields);
  }
  return data;
}

/** Download the PDF report for one screening. */
export async function downloadReport(assessmentId) {
  const res = await api(`/assessments/${assessmentId}/report.pdf`, { raw: true });
  const blob = await res.blob();
  const cd = res.headers.get("content-disposition") || "";
  const name = (cd.match(/filename="([^"]+)"/) || [])[1] || `GlucoTrack_report_${assessmentId}.pdf`;
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 15000);
  return name;
}
