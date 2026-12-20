import { useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { OPEN_TO, SECTORS, updateListingSchema } from "@tele/shared";
import type { MyOrg } from "@tele/shared";
import { ApiError, createInvite, sendEmailCode, updateMe, verifyEmailCode } from "../lib/api.js";
import { useAuth } from "../lib/auth.js";
import { TEAM_EMAIL, initials, longDate, place } from "../lib/format.js";
import { useMe } from "../lib/useMe.js";
import { mailTeam } from "../lib/web3forms.js";
import { Topbar } from "../components/AppShell.js";
import { Field } from "../components/Field.js";
import { MailIcon, PhoneIcon, UsersIcon } from "../components/Icons.js";
import { Picker, TrustLabels } from "../components/Labels.js";
import { ShareButton } from "../components/ShareButton.js";
import { SignInOptions } from "../components/SignInOptions.js";

const JOINED: Record<string, string> = {
  creator: "Listed it",
  teammate_link: "Joined with a teammate link",
  referral_takeover: "Joined through a referral",
  team: "Added by the Tele-Upchaar team",
};

/** Shown when no one is signed in, or the account has no listing. */
export function NoListing({ title }: { title: string }) {
  const { session } = useAuth();
  return (
    <>
      <Topbar>
        <strong>{title}</strong>
      </Topbar>
      <main className="page page-narrow">
        {!session ? (
          <div className="card">
            <h1 style={{ marginBottom: 12 }}>Sign in</h1>
            <SignInOptions redirectTo={window.location.pathname} />
          </div>
        ) : (
          <div className="card stack">
            <h1>No listing yet</h1>
            <p className="muted">This account does not belong to an NGO on the directory. List yours, or open the teammate link a colleague sent you.</p>
            <div>
              <Link className="btn btn-primary" to="/list">
                List your NGO
              </Link>
            </div>
          </div>
        )}
      </main>
    </>
  );
}

export function MyNgoPage() {
  const { me, loading, error, reload } = useMe();
  if (loading) return <Loading />;
  if (error) return <p className="notice is-error">{error}</p>;
  if (!me?.org) return <NoListing title="My NGO" />;
  const org = me.org;

  return (
    <>
      <Topbar>
        <strong>My NGO</strong>
      </Topbar>
      <main className="page">
        <div className="page-head">
          <span className="avatar avatar-lg" aria-hidden="true">
            {initials(org.display_name)}
          </span>
          <div style={{ flex: 1 }}>
            <h1>{org.display_name}</h1>
            <p>{place(org)}</p>
            <div style={{ marginTop: 6 }}>
              <TrustLabels verified={org.verified_ngo} confirmed={org.contact_confirmed} />
            </div>
          </div>
          <Link className="btn" to={`/ngo/${org.id}`}>
            See public listing
          </Link>
        </div>

        {!org.contact_confirmed && <ConfirmCard org={org} onConfirmed={reload} />}
        <TeamCard org={org} />
        <EditCard org={org} onSaved={reload} />
      </main>
    </>
  );
}

function Loading() {
  return (
    <>
      <Topbar>
        <strong>Loading…</strong>
      </Topbar>
      <main className="page muted">Loading…</main>
    </>
  );
}

function ConfirmCard({ org, onConfirmed }: { org: MyOrg; onConfirmed: () => void }) {
  const { token } = useAuth();
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [message, setMessage] = useState<{ tone: "error" | "success"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  async function send() {
    setBusy(true);
    setMessage(null);
    try {
      setSentTo((await sendEmailCode(token!)).sent_to);
    } catch (err) {
      setMessage({ tone: "error", text: err instanceof Error ? err.message : "Could not send the code." });
    } finally {
      setBusy(false);
    }
  }

  async function verify(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMessage(null);
    try {
      await verifyEmailCode(code.trim(), token!);
      onConfirmed();
    } catch (err) {
      setMessage({ tone: "error", text: err instanceof ApiError ? err.message : "Could not check the code." });
      setBusy(false);
    }
  }

  return (
    <section className="card card-highlight">
      <div className="card-head">
        <div>
          <h2>Confirm your contact</h2>
          <p className="muted small">
            Until you do, others see only the facts from the government record, and you cannot see other NGOs' contact details.
          </p>
        </div>
      </div>
      {message && <p className={`notice is-${message.tone}`}>{message.text}</p>}

      {org.darpan_email_masked && (
        <div className="option">
          <MailIcon />
          <div className="body">
            <strong>Get a code at the email on your Darpan record</strong>
            <p className="muted small">
              We send a code to {org.darpan_email_masked}. If that inbox belongs to your founder or office, ask them to pass the code on.
            </p>
            {!sentTo ? (
              <button type="button" className="btn btn-sm" style={{ marginTop: 8 }} disabled={busy} onClick={() => void send()}>
                Send the code
              </button>
            ) : (
              <form className="row" style={{ marginTop: 8 }} onSubmit={verify}>
                <label className="sr-only" htmlFor="code">
                  Code
                </label>
                <input id="code" className="code-input" inputMode="numeric" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} placeholder="000000" />
                <button type="submit" className="btn btn-primary" disabled={busy || code.length !== 6}>
                  Confirm
                </button>
                <button type="button" className="link-btn small" onClick={() => void send()} disabled={busy}>
                  Send again
                </button>
              </form>
            )}
          </div>
        </div>
      )}

      <div className="option">
        <PhoneIcon />
        <div className="body">
          <strong>Talk to the Tele-Upchaar team</strong>
          <p className="muted small">A short call, and we confirm you. Write to us with a number we can call.</p>
          <a
            className="btn btn-sm"
            style={{ marginTop: 8 }}
            href={mailTeam(`Confirm our contact: ${org.display_name}`, `Listing: ${window.location.origin}/ngo/${org.id}\nA number to call:\n`)}
          >
            Email {TEAM_EMAIL}
          </a>
        </div>
      </div>
    </section>
  );
}

function TeamCard({ org }: { org: MyOrg }) {
  const { token } = useAuth();
  const [invite, setInvite] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function make() {
    setError(null);
    try {
      setInvite((await createInvite(token!)).url);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not make a link.");
    }
  }

  return (
    <section className="card">
      <div className="card-head">
        <h2>Team</h2>
        {!invite && (
          <button type="button" className="btn btn-sm" onClick={() => void make()}>
            <UsersIcon size={14} /> Invite a teammate
          </button>
        )}
      </div>
      {error && <p className="notice is-error">{error}</p>}
      {invite && (
        <div style={{ marginBottom: 14 }}>
          <ShareButton url={invite} text={`Join ${org.display_name} on the Tele-Upchaar NGO Directory as our contact:`} />
          <p className="small muted" style={{ marginTop: 6 }}>
            Works once, for 7 days. The person who opens it joins your listing and becomes its contact.
          </p>
        </div>
      )}
      <div className="table-wrap">
        <table className="table">
          <thead>
            <tr>
              <th scope="col">Member</th>
              <th scope="col">How they joined</th>
              <th scope="col" className="col-hide">
                Since
              </th>
            </tr>
          </thead>
          <tbody>
            {org.members.map((m) => (
              <tr key={`${m.email}-${m.created_at}`}>
                <td>{m.email ?? "—"}</td>
                <td>{JOINED[m.joined_via] ?? m.joined_via}</td>
                <td className="col-hide">{longDate(m.created_at)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {org.contact && (
        <p className="small muted" style={{ marginTop: 10 }}>
          Contact shown to other NGOs: <strong>{org.contact.name}</strong>
          {org.contact.email ? ` · ${org.contact.email}` : ""}
        </p>
      )}
    </section>
  );
}

function EditCard({ org, onSaved }: { org: MyOrg; onSaved: () => void }) {
  const { token } = useAuth();
  const initial = () => ({
    display_name: org.display_name,
    mission: org.mission ?? "",
    website: org.website ?? "",
    sectors: org.sectors,
    open_to: org.open_to,
    open_to_other: org.open_to_other ?? "",
    looking_for: org.looking_for ?? "",
    contact_person: org.contact?.name ?? "",
    contact_role: org.contact?.role ?? "",
    contact_phone: org.contact?.phone ?? "",
    contact_whatsapp: org.contact?.whatsapp ?? "",
    open_to_contact: org.open_to_contact,
  });
  const [form, setForm] = useState(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => setForm(initial()), [org]); // eslint-disable-line react-hooks/exhaustive-deps

  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) => {
    setSaved(false);
    setForm({ ...form, [k]: v });
  };

  async function save(e: FormEvent) {
    e.preventDefault();
    const parsed = updateListingSchema.safeParse(form);
    if (!parsed.success) {
      setErrors(Object.fromEntries(parsed.error.issues.map((i) => [i.path.join("."), i.message])));
      return;
    }
    setErrors({});
    setBusy(true);
    try {
      await updateMe(parsed.data, token!);
      setSaved(true);
      onSaved();
    } catch (err) {
      setErrors({ form: err instanceof Error ? err.message : "Could not save." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card">
      <div className="card-head">
        <h2>Your listing</h2>
      </div>
      {!org.contact_confirmed && (
        <p className="notice is-info">You can edit everything now. It shows to others once your contact is confirmed.</p>
      )}
      {errors.form && <p className="notice is-error">{errors.form}</p>}
      <form onSubmit={save}>
        <Field id="e-name" label="Name to show" error={errors.display_name}>
          <input id="e-name" value={form.display_name} onChange={(e) => set("display_name", e.target.value)} maxLength={120} />
        </Field>
        <Field id="e-mission" label="What your NGO does" error={errors.mission}>
          <textarea id="e-mission" value={form.mission} onChange={(e) => set("mission", e.target.value)} maxLength={1200} />
        </Field>
        <Field id="e-web" label="Website or social page" optional error={errors.website}>
          <input id="e-web" type="url" value={form.website} onChange={(e) => set("website", e.target.value)} />
        </Field>
        <div className="field">
          <span className="field-label">Areas you work in</span>
          <Picker options={SECTORS} value={form.sectors} onChange={(v) => set("sectors", v)} label="Areas you work in" />
          {errors.sectors && <p className="error">{errors.sectors}</p>}
        </div>
        <div className="field">
          <span className="field-label">You are open to</span>
          <Picker options={OPEN_TO} value={form.open_to} onChange={(v) => set("open_to", v as typeof form.open_to)} label="You are open to" />
        </div>
        {form.open_to.includes("other") && (
          <Field id="e-other" label="Other: what is it?" error={errors.open_to_other}>
            <input id="e-other" value={form.open_to_other} onChange={(e) => set("open_to_other", e.target.value)} maxLength={80} />
          </Field>
        )}
        <Field id="e-looking" label="What you are looking for right now" optional error={errors.looking_for}>
          <input id="e-looking" value={form.looking_for} onChange={(e) => set("looking_for", e.target.value)} maxLength={200} />
        </Field>

        <h3 style={{ margin: "18px 0 10px" }}>Contact person</h3>
        <div className="grid-2">
          <Field id="e-cname" label="Name" error={errors.contact_person}>
            <input id="e-cname" value={form.contact_person} onChange={(e) => set("contact_person", e.target.value)} />
          </Field>
          <Field id="e-crole" label="Role" optional>
            <input id="e-crole" value={form.contact_role} onChange={(e) => set("contact_role", e.target.value)} />
          </Field>
          <Field id="e-cphone" label="Phone" optional error={errors.contact_phone}>
            <input id="e-cphone" type="tel" value={form.contact_phone} onChange={(e) => set("contact_phone", e.target.value)} />
          </Field>
          <Field id="e-cwa" label="WhatsApp" optional error={errors.contact_whatsapp}>
            <input id="e-cwa" type="tel" value={form.contact_whatsapp} onChange={(e) => set("contact_whatsapp", e.target.value)} />
          </Field>
        </div>
        <label className="consent">
          <input type="checkbox" checked={form.open_to_contact} onChange={(e) => set("open_to_contact", e.target.checked)} />
          <span>Show our contact details and accept requests from NGOs whose contacts are confirmed.</span>
        </label>
        <div className="row" style={{ marginTop: 12 }}>
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {busy ? "Saving…" : "Save changes"}
          </button>
          {saved && <span className="small muted">Saved.</span>}
        </div>
      </form>
    </section>
  );
}
