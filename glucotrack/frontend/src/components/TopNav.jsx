import { useEffect, useState } from "react";
import { useApp } from "../lib/context";
import { initials, roleLabel } from "../lib/format";
import { Link } from "../lib/router";
import { Icon } from "./ui";

function useTheme() {
  const [theme, setTheme] = useState(() => { try { return localStorage.getItem("glucotrack.theme") || "dark"; } catch { return "dark"; } });
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try { localStorage.setItem("glucotrack.theme", theme); } catch { /* ignore */ }
  }, [theme]);
  return [theme, () => setTheme(theme === "dark" ? "light" : "dark")];
}

export function Brand() {
  return (
    <Link to="/" className="brand" aria-label="GlucoTrack home">
      <span className="mark"><Icon name="logo" size={18} stroke={1.6} /></span>
      GlucoTrack
    </Link>
  );
}

export default function TopNav({ path }) {
  const { user, signOut, confirm } = useApp();
  const [theme, toggle] = useTheme();
  const [menuOpen, setMenuOpen] = useState(false);
  useEffect(() => { setMenuOpen(false); }, [path]);
  const on = (p, exact) => (exact ? path === p : path === p || path.startsWith(p + "/")) ? "on" : "";

  const appLinks = [
    ["/app", "Dashboard", true],
    ["/app/screen", "Screen a patient"],
    ["/app/patients", "Patients"],
    ["/app/records", "Reports"],
    ...(user?.role === "admin" ? [["/app/team", "Team"], ["/app/audit", "Audit log"]] : []),
  ];
  const publicLinks = [["/", "Home", true], ["/screening", "Check your risk"]];
  const links = user ? appLinks : publicLinks;

  const logout = async () => {
    if (await confirm({ title: "Sign out?", message: "You will need to sign in again to see patient records.", confirmLabel: "Sign out" })) signOut();
  };

  return (
    <header className="topbar">
      <div className="container">
        <Brand />
        <nav className={`nav${menuOpen ? " open" : ""}`} aria-label="Main">
          {links.map(([to, label, exact]) => <Link key={to} to={to} className={on(to, exact)}>{label}</Link>)}
        </nav>
        <div className="nav-right">
          <button className="btn ghost icon-btn menu-btn" onClick={() => setMenuOpen(!menuOpen)} aria-expanded={menuOpen} aria-label="Open the menu"><Icon name={menuOpen ? "x" : "menu"} /></button>
          <button className="btn ghost icon-btn" onClick={toggle} title={theme === "dark" ? "Use the light theme" : "Use the dark theme"}
            aria-label={theme === "dark" ? "Use the light theme" : "Use the dark theme"}><Icon name={theme === "dark" ? "sun" : "moon"} /></button>
          {user ? (
            <>
              <div className="user-chip" title={`${user.full_name}, ${user.hospital_name}`}>
                <span className="avatar">{initials(user.full_name)}</span>
                <span className="who"><b>{user.full_name}</b><span>{roleLabel[user.role]}, {user.hospital_name}</span></span>
              </div>
              <button className="btn ghost icon-btn" onClick={logout} title="Sign out" aria-label="Sign out"><Icon name="logout" /></button>
            </>
          ) : (
            <>
              <Link to="/login" className="btn">Hospital sign in</Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
