import { useState, type FormEvent } from "react";
import { useAuth } from "../lib/auth.js";
import { Field } from "./Field.js";
import { GoogleIcon } from "./Icons.js";

/**
 * Google or an email link, both returning to `redirectTo`. Calls `onSignedIn` when sign-in finished
 * on the spot (demo mode); otherwise the person comes back through the link or from Google.
 */
export function SignInOptions({ redirectTo, onSignedIn, googleLabel = "Continue with Google" }: { redirectTo: string; onSignedIn?: () => void; googleLabel?: string }) {
  const { signIn, signInWithGoogle, demo } = useAuth();
  const [email, setEmail] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "sent">("idle");
  const [error, setError] = useState<string | null>(null);

  async function google() {
    setError(null);
    try {
      await signInWithGoogle(redirectTo);
      if (demo) onSignedIn?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not reach Google.");
    }
  }

  async function emailLink(e: FormEvent) {
    e.preventDefault();
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) {
      setError("Enter a valid email.");
      return;
    }
    setError(null);
    setState("sending");
    try {
      await signIn(email, redirectTo);
      if (demo) onSignedIn?.();
      else setState("sent");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send the link.");
      setState("idle");
    }
  }

  if (state === "sent") {
    return (
      <p className="notice is-success">
        We sent a sign-in link to <strong>{email.trim()}</strong>. Open it on this device to continue. It can take a minute to arrive; check spam too.
      </p>
    );
  }

  return (
    <div>
      {error && <p className="notice is-error">{error}</p>}
      <button type="button" className="btn btn-block google-btn" onClick={() => void google()}>
        <GoogleIcon /> {googleLabel}
      </button>
      <div className="divider">or</div>
      <form onSubmit={emailLink}>
        <Field id="signin-email" label="Email me a sign-in link">
          <input id="signin-email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.org" />
        </Field>
        <button type="submit" className="btn btn-block" disabled={state === "sending"}>
          {state === "sending" ? "Sending…" : "Email me a link"}
        </button>
      </form>
    </div>
  );
}
