import { Link } from "react-router-dom";
import { Topbar } from "../components/AppShell.js";

export function NotFoundPage() {
  return (
    <>
      <Topbar>
        <strong>Not found</strong>
      </Topbar>
      <main className="page page-narrow">
        <h1>Page not found</h1>
        <p className="muted" style={{ margin: "6px 0 14px" }}>
          That link does not go anywhere.
        </p>
        <Link className="btn" to="/">
          Back to the directory
        </Link>
      </main>
    </>
  );
}
