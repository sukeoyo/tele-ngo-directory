import { useEffect, useState, type FormEvent } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { acceptInviteSchema } from "@tele/shared";
import type { InviteInfo } from "@tele/shared";
import { ApiError, acceptInvite, getInvite } from "../lib/api.js";
import { useAuth } from "../lib/auth.js";
import { Topbar } from "../components/AppShell.js";
import { Field } from "../components/Field.js";
import { SignInOptions } from "../components/SignInOptions.js";

/** /invite/:token — a teammate link. The person who accepts joins the listing and becomes its contact. */
export function InvitePage() {
  const { token: inviteToken = "" } = useParams();
  const { session, token } = useAuth();
  const navigate = useNavigate();
  const [info, setInfo] = useState<InviteInfo | null>(null);
  const [gone, setGone] = useState(false);
  const [form, setForm] = useState({ name: "", role: "", phone: "", whatsapp: "", contact_consent: false });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    getInvite(inviteToken).then(setInfo).catch(() => setGone(true));
  }, [inviteToken]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const parsed = acceptInviteSchema.safeParse(form);
    if (!parsed.success) {
      setErrors(Object.fromEntries(parsed.error.issues.map((i) => [i.path.join("."), i.message])));
      return;
    }
    setBusy(true);
    try {
      await acceptInvite(inviteToken, parsed.data, token!);
      navigate("/my-ngo");
    } catch (err) {
      setErrors({ form: err instanceof ApiError ? err.message : "Could not accept the link." });
      setBusy(false);
    }
  }

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm({ ...form, [k]: k === "contact_consent" ? e.target.checked : e.target.value });

  return (
    <>
      <Topbar>
        <strong>Join your team</strong>
      </Topbar>
      <main className="page page-narrow">
        {gone && (
          <div className="card stack">
            <h1>This link has expired or was already used</h1>
            <p className="muted">A teammate link works once, for 7 days. Ask your teammate for a new one.</p>
          </div>
        )}
        {info && (
          <div className="card">
            <h1 style={{ marginBottom: 6 }}>Become the contact for {info.org_name}</h1>
            <p className="muted" style={{ marginBottom: 16 }}>
              {info.invited_by ? `${info.invited_by} invited you. ` : ""}NGOs on the directory will reach {info.org_name} through you.
            </p>
            {!session ? (
              <SignInOptions redirectTo={`/invite/${inviteToken}`} />
            ) : (
              <form onSubmit={submit}>
                {errors.form && <p className="notice is-error">{errors.form}</p>}
                <Field id="inv-name" label="Your name" error={errors.name}>
                  <input id="inv-name" value={form.name} onChange={set("name")} autoComplete="name" />
                </Field>
                <Field id="inv-role" label="Your role" optional>
                  <input id="inv-role" value={form.role} onChange={set("role")} placeholder="Programme coordinator" />
                </Field>
                <div className="grid-2">
                  <Field id="inv-phone" label="Phone" optional error={errors.phone}>
                    <input id="inv-phone" type="tel" value={form.phone} onChange={set("phone")} autoComplete="tel" />
                  </Field>
                  <Field id="inv-wa" label="WhatsApp" optional error={errors.whatsapp}>
                    <input id="inv-wa" type="tel" value={form.whatsapp} onChange={set("whatsapp")} />
                  </Field>
                </div>
                <label className="consent">
                  <input type="checkbox" checked={form.contact_consent} onChange={set("contact_consent")} />
                  <span>I agree to show these details to NGOs on the directory whose contacts are confirmed.</span>
                </label>
                {errors.contact_consent && <p className="field error">{errors.contact_consent}</p>}
                <button type="submit" className="btn btn-primary" disabled={busy}>
                  {busy ? "Joining…" : `Join ${info.org_name}`}
                </button>
              </form>
            )}
          </div>
        )}
      </main>
    </>
  );
}
