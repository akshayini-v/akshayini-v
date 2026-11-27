// App-wide state: signed-in user, toast notifications and confirmation dialogs.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { api, setUnauthorizedHandler, tokenStore } from "./api";
import { navigate } from "./router";

const Ctx = createContext(null);
export const useApp = () => useContext(Ctx);

export function AppProvider({ children }) {
  const [user, setUser] = useState(null);
  const [checking, setChecking] = useState(!!tokenStore.get());
  const [toasts, setToasts] = useState([]);
  const [dialog, setDialog] = useState(null);
  const idRef = useRef(0);

  const toast = useCallback((type, title, text) => {
    const id = ++idRef.current;
    setToasts((t) => [...t, { id, type, title, text }].slice(-2));   // never more than 2 on screen
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), type === "error" ? 6000 : 3000);
  }, []);
  const dismiss = (id) => setToasts((t) => t.filter((x) => x.id !== id));

  /** confirm({title, message, confirmLabel, danger}) -> Promise<boolean> */
  const confirm = useCallback((opts) => new Promise((resolve) => setDialog({ ...opts, resolve })), []);

  const signOut = useCallback(async (reason) => {
    try { if (tokenStore.get()) await api("/auth/logout", { method: "POST" }); } catch { /* ignore */ }
    tokenStore.clear();
    setUser(null);
    navigate("/login");
    if (reason) toast("info", "Signed out", reason);
  }, [toast]);

  useEffect(() => {
    setUnauthorizedHandler((msg) => {
      tokenStore.clear();
      setUser(null);
      navigate("/login");
      toast("error", "Please sign in again", msg);
    });
    if (!tokenStore.get()) return;
    api("/auth/me").then(setUser).catch(() => tokenStore.clear()).finally(() => setChecking(false));
  }, [toast]);

  const startSession = useCallback((data) => {
    tokenStore.set(data.access_token);
    setUser(data.user);
  }, []);

  const value = useMemo(() => ({ user, setUser, checking, toast, confirm, signOut, startSession }),
    [user, checking, toast, confirm, signOut, startSession]);

  return (
    <Ctx.Provider value={value}>
      {children}
      <div className="toasts" role="status" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`toast ${t.type}`}>
            <div><b>{t.title}</b>{t.text && <span className="muted">{t.text}</span>}</div>
            <button onClick={() => dismiss(t.id)} aria-label="Dismiss notification">×</button>
          </div>
        ))}
      </div>
      {dialog && <ConfirmDialog {...dialog} close={(ok) => { dialog.resolve(ok); setDialog(null); }} />}
    </Ctx.Provider>
  );
}

function ConfirmDialog({ title, message, confirmLabel = "Confirm", cancelLabel = "Cancel", danger, close }) {
  const okRef = useRef(null);
  useEffect(() => {
    okRef.current?.focus();
    const onKey = (e) => { if (e.key === "Escape") close(false); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [close]);
  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && close(false)}>
      <div className="modal" role="alertdialog" aria-modal="true" aria-labelledby="dlg-title">
        <div className="modal-head"><h3 id="dlg-title">{title}</h3></div>
        <div className="modal-body">{message}</div>
        <div className="modal-foot">
          <button className="btn ghost" onClick={() => close(false)}>{cancelLabel}</button>
          <button ref={okRef} className={`btn ${danger ? "danger" : "primary"}`} onClick={() => close(true)}>{confirmLabel}</button>
        </div>
      </div>
    </div>
  );
}
