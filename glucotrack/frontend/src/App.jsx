import { useEffect } from "react";
import TopNav from "./components/TopNav";
import { Empty, Loading } from "./components/ui";
import { useApp } from "./lib/context";
import { Link, match, navigate, useRoute } from "./lib/router";
import { Audit, Team } from "./pages/Admin";
import { Login, Register } from "./pages/Auth";
import Dashboard from "./pages/Dashboard";
import Landing from "./pages/Landing";
import NewScreening from "./pages/NewScreening";
import PatientDetail from "./pages/PatientDetail";
import Patients from "./pages/Patients";
import Records from "./pages/Records";
import Screening from "./pages/Screening";

function Redirect({ to }) {
  useEffect(() => { navigate(to); }, [to]);
  return null;
}

function NotFound() {
  return <div className="container page"><div className="card"><Empty icon="info" title="Page not found" text="The address may be wrong, or the page may have moved."
    action={<Link to="/" className="btn">Back to home</Link>} /></div></div>;
}

function Forbidden() {
  return <div className="container page"><div className="card"><Empty icon="lock" title="Administrators only" text="Your role cannot open this page. Ask an administrator if you need access."
    action={<Link to="/app" className="btn">Back to the dashboard</Link>} /></div></div>;
}

export default function App() {
  const { user, checking } = useApp();
  const { path, query } = useRoute();

  let page;
  if (checking) page = <Loading text="Checking your session…" />;
  else if (path === "/") page = user ? <Redirect to="/app" /> : <Landing />;
  else if (path === "/screening") page = <Screening />;
  else if (path === "/login") page = user ? <Redirect to="/app" /> : <Login />;
  else if (path === "/register") page = user ? <Redirect to="/app" /> : <Register />;
  else if (path === "/app" || path.startsWith("/app/")) {
    if (!user) page = <Redirect to="/login" />;
    else if (path === "/app") page = <Dashboard />;
    else if (path === "/app/screen") page = <NewScreening key={query.get("ref") || "new"} query={query} />;
    else if (path === "/app/patients") page = <Patients />;
    else if (path === "/app/records") page = <Records />;
    else if (path === "/app/team") page = user.role === "admin" ? <Team /> : <Forbidden />;
    else if (path === "/app/audit") page = user.role === "admin" ? <Audit /> : <Forbidden />;
    else {
      const m = match("/app/patients/:ref", path);
      page = m ? <PatientDetail key={m.ref} reference={m.ref} query={query} /> : <NotFound />;
    }
  } else page = <NotFound />;

  return (<><TopNav path={path} /><main id="main">{page}</main></>);
}
