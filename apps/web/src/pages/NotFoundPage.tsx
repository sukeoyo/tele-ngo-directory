import { Link } from "react-router-dom";
import { Topbar } from "../components/AppShell.js";

export function NotFoundPage() {
  return (
    <>
      <Topbar>
        <strong>Not found</strong>
      </Topbar>
      <main className="page page-narrow">
        <h1 style={{ marginBottom: 14 }}>Page not found</h1>
        <Link className="btn" to="/">
          Back to the directory
        </Link>
      </main>
    </>
  );
}
