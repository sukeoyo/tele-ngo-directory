import { useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { contactSchema, whatsappUrl } from "@tele/shared";
import type { NgoProfile } from "@tele/shared";
import { ApiError, contactNgo, endorseNgo, getNgo, unendorseNgo } from "../lib/api.js";
import { useAuth } from "../lib/auth.js";
import { initials, longDate, openToLabel, place, sectorLabel } from "../lib/format.js";
import { useMe } from "../lib/useMe.js";
import { Dialog } from "./Dialog.js";
import { FeedbackDialog } from "./FeedbackDialog.js";
import { Field } from "./Field.js";
import { CloseIcon, FlagIcon, LockIcon, MailIcon, PhoneIcon } from "./Icons.js";
import { Chips, TrustLabels } from "./Labels.js";

const ENTITY: Record<NgoProfile["entity_type"], string> = {
  trust: "Trust",
  society: "Society",
  section_8: "Section 8 company",
  other: "Other",
};

export function ProfilePanel({ id, onClose }: { id: string; onClose: () => void }) {
  const { token } = useAuth();
  const { me } = useMe();
  const [ngo, setNgo] = useState<NgoProfile | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [requestOpen, setRequestOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);

  useEffect(() => {
    let live = true;
    setNgo(null);
    setError(null);
    getNgo(id, token)
      .then((p) => live && setNgo(p))
      .catch((err: unknown) => live && setError(err instanceof ApiError && err.status === 404 ? "This listing is not available." : "Could not load this NGO."));
    return () => {
      live = false;
    };
  }, [id, token]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && !requestOpen && !reportOpen && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, requestOpen, reportOpen]);

  async function toggleEndorse() {
    if (!ngo || !token) return;
    if (ngo.viewer.has_endorsed) await unendorseNgo(ngo.id, token);
    else await endorseNgo(ngo.id, "", token);
    setNgo(await getNgo(ngo.id, token));
  }

  const viewerName = me?.org?.contact?.name ?? "";
  const viewerOrg = me?.org?.display_name ?? "";
  const greeting = `Hi, I'm ${viewerName || "writing"}${viewerOrg ? ` from ${viewerOrg}` : ""}. We found you on the Tele-Upchaar NGO Directory and would like to talk about working together.`;
  const wa = ngo?.contact && ngo.viewer.can_contact ? whatsappUrl(ngo.contact.whatsapp ?? ngo.contact.phone ?? "", greeting) : null;

  return (
    <aside className="panel" aria-label={ngo ? ngo.display_name : "NGO details"}>
      <div className="panel-head">
        {ngo && (
          <span className="avatar avatar-lg" aria-hidden="true">
            {initials(ngo.display_name)}
          </span>
        )}
        <div className="title">
          <h2>{ngo?.display_name ?? (error ? "Not available" : "Loading…")}</h2>
          {ngo && <p className="muted small">{place(ngo)}</p>}
          {ngo && (
            <div style={{ marginTop: 6 }}>
              <TrustLabels verified={ngo.verified_ngo} confirmed={ngo.contact_confirmed} />
            </div>
          )}
        </div>
        <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
          <CloseIcon />
        </button>
      </div>

      {error && <div className="panel-section muted">{error}</div>}

      {ngo && (
        <>
          {!ngo.contact_confirmed && !ngo.viewer.is_member && (
            <div className="panel-section">
              <p className="notice is-info" style={{ margin: 0 }}>
                Until someone from this NGO confirms they belong to it, we show only the facts from its government record.
              </p>
            </div>
          )}

          <ReachOut
            ngo={ngo}
            whatsapp={wa}
            onRequest={() => setRequestOpen(true)}
            onEndorse={() => void toggleEndorse()}
          />

          {(ngo.mission || ngo.looking_for) && (
            <div className="panel-section stack">
              {ngo.mission && (
                <div>
                  <h3>About</h3>
                  <p>{ngo.mission}</p>
                </div>
              )}
              {ngo.looking_for && (
                <div>
                  <h3>Looking for</h3>
                  <p>{ngo.looking_for}</p>
                </div>
              )}
            </div>
          )}

          <div className="panel-section stack">
            {ngo.open_to.length > 0 && (
              <div>
                <h3>Open to</h3>
                <Chips items={ngo.open_to} label={(s) => (s === "other" && ngo.open_to_other ? ngo.open_to_other : openToLabel(s))} max={20} />
              </div>
            )}
            <div>
              <h3>Areas of work</h3>
              <Chips items={ngo.sectors} label={sectorLabel} max={30} />
            </div>
          </div>

          <div className="panel-section">
            <h3>Details</h3>
            <dl className="facts">
              <dt>Type</dt>
              <dd>{ENTITY[ngo.entity_type]}</dd>
              <dt>Location</dt>
              <dd>{place(ngo) || "—"}</dd>
              {ngo.website && (
                <>
                  <dt>Website</dt>
                  <dd>
                    <a href={ngo.website} target="_blank" rel="noopener noreferrer">
                      {ngo.website.replace(/^https?:\/\//, "")}
                    </a>
                  </dd>
                </>
              )}
              {ngo.referred_by && (
                <>
                  <dt>Referred by</dt>
                  <dd>{ngo.referred_by}</dd>
                </>
              )}
              <dt>On the directory</dt>
              <dd>Since {longDate(ngo.member_since)}</dd>
              {ngo.endorsement_count > 0 && (
                <>
                  <dt>Endorsements</dt>
                  <dd>{ngo.endorsements.map((e) => e.endorser_name).join(", ") || ngo.endorsement_count}</dd>
                </>
              )}
            </dl>
          </div>

          <div className="panel-section">
            <button type="button" className="link-btn small muted" onClick={() => setReportOpen(true)}>
              <span className="row">
                <FlagIcon size={14} /> Report this listing
              </span>
            </button>
          </div>
        </>
      )}

      {requestOpen && ngo && <RequestDialog ngo={ngo} onClose={() => setRequestOpen(false)} />}
      {reportOpen && ngo && <FeedbackDialog listing={{ id: ngo.id, name: ngo.display_name }} onClose={() => setReportOpen(false)} />}
    </aside>
  );
}

function ReachOut({ ngo, whatsapp, onRequest, onEndorse }: { ngo: NgoProfile; whatsapp: string | null; onRequest: () => void; onEndorse: () => void }) {
  if (ngo.viewer.is_member) {
    return (
      <div className="panel-section">
        <p className="notice is-info" style={{ margin: 0 }}>
          This is your listing. <Link to="/my-ngo">Edit it in My NGO</Link>.
        </p>
      </div>
    );
  }

  if (ngo.contact && ngo.viewer.can_contact) {
    const c = ngo.contact;
    return (
      <div className="panel-section">
        <h3>Contact</h3>
        <div className="contact-card stack">
          <div>
            <strong>{c.name}</strong>
            {c.role && <span className="muted"> · {c.role}</span>}
          </div>
          {c.email && (
            <div className="row small">
              <MailIcon size={14} /> <a href={`mailto:${c.email}`}>{c.email}</a>
            </div>
          )}
          {c.phone && (
            <div className="row small">
              <PhoneIcon size={14} /> <a href={`tel:${c.phone.replace(/\s/g, "")}`}>{c.phone}</a>
            </div>
          )}
          <div className="row">
            {whatsapp && (
              <a className="btn btn-whatsapp" href={whatsapp} target="_blank" rel="noopener noreferrer">
                Message on WhatsApp
              </a>
            )}
            <button type="button" className="btn" onClick={onRequest}>
              Send a request
            </button>
            {ngo.viewer.can_endorse && (
              <button type="button" className="btn btn-ghost btn-sm" onClick={onEndorse} aria-pressed={ngo.viewer.has_endorsed}>
                {ngo.viewer.has_endorsed ? "Endorsed" : "Endorse"}
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  let reason: React.ReactNode;
  if (!ngo.contact_confirmed) reason = "This NGO has not confirmed its contact yet, so it cannot be reached through the directory.";
  else if (!ngo.viewer.signed_in)
    reason = (
      <>
        Contact details are shared between NGOs on the directory. <Link to="/list">List your NGO</Link> or{" "}
        <Link to="/sign-in">sign in</Link>.
      </>
    );
  else
    reason = (
      <>
        Confirm your own NGO's contact to see contact details and send requests. <Link to="/my-ngo">Go to My NGO</Link>.
      </>
    );

  return (
    <div className="panel-section">
      <h3>Contact</h3>
      <div className="locked">
        <LockIcon />
        <span>{reason}</span>
      </div>
    </div>
  );
}

function RequestDialog({ ngo, onClose }: { ngo: NgoProfile; onClose: () => void }) {
  const { token } = useAuth();
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [state, setState] = useState<"idle" | "sending" | "sent">("idle");

  async function submit(e: FormEvent) {
    e.preventDefault();
    const parsed = contactSchema.safeParse({ subject, message });
    if (!parsed.success) {
      setErrors(Object.fromEntries(parsed.error.issues.map((i) => [String(i.path[0]), i.message])));
      return;
    }
    setState("sending");
    try {
      await contactNgo(ngo.id, parsed.data, token!);
      setState("sent");
    } catch (err) {
      setErrors({ form: err instanceof Error ? err.message : "Could not send." });
      setState("idle");
    }
  }

  return (
    <Dialog title={`Send a request to ${ngo.display_name}`} onClose={onClose}>
      {state === "sent" ? (
        <div className="stack">
          <p>Sent. {ngo.display_name} will see it in their Requests, and gets an email about it.</p>
          <button type="button" className="btn" onClick={onClose}>
            Close
          </button>
        </div>
      ) : (
        <form onSubmit={submit}>
          {errors.form && <p className="notice is-error">{errors.form}</p>}
          <Field id="req-subject" label="Subject" error={errors.subject}>
            <input id="req-subject" value={subject} onChange={(e) => setSubject(e.target.value)} maxLength={140} />
          </Field>
          <Field id="req-message" label="Message" hint="What you have in mind, and how to reach you." error={errors.message}>
            <textarea id="req-message" value={message} onChange={(e) => setMessage(e.target.value)} maxLength={2000} />
          </Field>
          <div className="row">
            <button type="submit" className="btn btn-primary" disabled={state === "sending"}>
              {state === "sending" ? "Sending…" : "Send request"}
            </button>
            <button type="button" className="btn btn-ghost" onClick={onClose}>
              Cancel
            </button>
          </div>
        </form>
      )}
    </Dialog>
  );
}
