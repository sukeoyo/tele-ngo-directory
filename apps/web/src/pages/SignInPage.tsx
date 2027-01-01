import { Link, useNavigate } from "react-router-dom";
import { Topbar } from "../components/AppShell.js";
import { SignInOptions } from "../components/SignInOptions.js";

export function SignInPage() {
  const navigate = useNavigate();
  return (
    <>
      <Topbar>
        <strong>Sign in</strong>
      </Topbar>
      <main className="page page-narrow">
        <div className="card">
          <h1 style={{ marginBottom: 14 }}>Sign in</h1>
          <SignInOptions redirectTo="/my-ngo" onSignedIn={() => navigate("/my-ngo")} />
        </div>
        <p className="muted small" style={{ marginTop: 14 }}>
          New here? <Link to="/list">List your NGO</Link>.
        </p>
      </main>
    </>
  );
}
