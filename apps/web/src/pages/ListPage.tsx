import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { OPEN_TO, SECTORS, STATES, entityTypeFor } from "@tele/shared";
import type { EntityType, PublishInput, PublishResponse, RegistryMatch } from "@tele/shared";
import { ApiError, createInvite, publishListing, searchRegistry } from "../lib/api.js";
import { useAuth } from "../lib/auth.js";
import { clearDraft, loadDraft, loadReferral, saveDraft, saveReferral, stepErrors, stepOf, toPublishInput, type Draft } from "../lib/draft.js";
import { openToLabel, sectorLabel } from "../lib/format.js";
import { useMe } from "../lib/useMe.js";
import { Topbar } from "../components/AppShell.js";
import { Field } from "../components/Field.js";
import { CheckIcon, SearchIcon } from "../components/Icons.js";
import { Picker } from "../components/Labels.js";
import { ShareButton } from "../components/ShareButton.js";
import { SignInOptions } from "../components/SignInOptions.js";
import { Stepper } from "../components/Stepper.js";
import { REASONS } from "./JoinPage.js";

const STEPS = ["Find your NGO", "Your details", "What you do", "Contact person", "Publish"];

const ENTITY_OPTIONS: { value: EntityType; label: string }[] = [
  { value: "trust", label: "Trust" },
  { value: "society", label: "Society" },
  { value: "section_8", label: "Section 8 company" },
  { value: "other", label: "Other" },
];

/** /list — add an NGO in five short steps. Signing in comes last, as the way to publish. */
export function ListPage() {
  const { token, session } = useAuth();
  const { me, loading } = useMe();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const referral = loadReferral();

  const [draft, setDraftState] = useState<Draft>(loadDraft);
  const [step, setStep] = useState(0);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [consents, setConsents] = useState({ adult: false, contact: false });
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<PublishResponse | null>(null);
  const autoPublished = useRef(false);

  const setDraft = (patch: Partial<Draft>) =>
    setDraftState((d) => {
      const next = { ...d, ...patch };
      saveDraft(next);
      return next;
    });

  function next() {
    const errs = stepErrors(draft, step);
    setErrors(errs);
    if (Object.keys(errs).length === 0) {
      setStep(step + 1);
      window.scrollTo(0, 0);
    }
  }

  async function publish(withConsents = consents) {
    if (!token) return;
    setBusy(true);
    setErrors({});
    try {
      const result = await publishListing(toPublishInput(draft, referral?.code, withConsents) as PublishInput, token);
      clearDraft();
      saveReferral(null);
      setDone(result);
    } catch (err) {
      if (err instanceof ApiError) {
        const fieldErrors = err.fieldErrors;
        const first = Object.keys(fieldErrors)[0];
        setErrors({ form: err.message, ...fieldErrors });
        if (first) setStep(stepOf(first));
        else if (err.status === 409) setStep(0);
      } else setErrors({ form: "Could not publish. Check your connection and try again." });
    } finally {
      setBusy(false);
    }
  }

  // Back from Google or an email link with ?publish=1: publish the saved draft once.
  useEffect(() => {
    if (params.get("publish") !== "1" || !token || loading || autoPublished.current || me?.org) return;
    autoPublished.current = true;
    setStep(4);
    setConsents({ adult: true, contact: true });
    void publish({ adult: true, contact: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params, token, loading, me]);

  if (done) return <Done result={done} draft={draft} />;

  if (!loading && me?.org) {
    return (
      <Shell>
        <div className="card stack">
          <h1>You already belong to {me.org.display_name}</h1>
          <p className="muted">One account belongs to one NGO. To list another NGO, sign in with a different email.</p>
          <div>
            <Link className="btn btn-primary" to="/my-ngo">
              Go to My NGO
            </Link>
          </div>
        </div>
      </Shell>
    );
  }

  return (
    <Shell>
      <Stepper steps={STEPS} current={step} />
      {referral && (
        <p className="notice is-success">
          Invited by <strong>{referral.referrer}</strong>. Your contact is confirmed as soon as you publish.
        </p>
      )}
      {errors.form && <p className="notice is-error">{errors.form}</p>}

      <div className="card">
        {step === 0 && <FindStep draft={draft} setDraft={setDraft} errors={errors} invited={Boolean(referral)} />}
        {step === 1 && <DetailsStep draft={draft} setDraft={setDraft} errors={errors} />}
        {step === 2 && <WorkStep draft={draft} setDraft={setDraft} errors={errors} />}
        {step === 3 && <ContactStep draft={draft} setDraft={setDraft} errors={errors} />}
        {step === 4 && (
          <PublishStep draft={draft} consents={consents} setConsents={setConsents} errors={errors}>
            {session ? (
              <button
                type="button"
                className="btn btn-primary"
                disabled={busy}
                onClick={() => {
                  if (!consents.adult || !consents.contact) setErrors({ consents: "Tick both boxes to publish." });
                  else void publish();
                }}
              >
                {busy ? "Publishing…" : "Publish listing"}
              </button>
            ) : (
              <div style={{ maxWidth: 360 }}>
                <p className="small muted" style={{ marginBottom: 10 }}>
                  Sign in to publish. You will use it to edit the listing and read requests.
                </p>
                {consents.adult && consents.contact ? (
                  <SignInOptions redirectTo="/list?publish=1" googleLabel="Publish with Google" onSignedIn={() => navigate("/list?publish=1")} />
                ) : (
                  <p className="notice is-info">Tick both boxes above to continue.</p>
                )}
              </div>
            )}
          </PublishStep>
        )}

        {step < 4 && (
          <div className="wizard-actions">
            {step > 0 && (
              <button type="button" className="btn btn-ghost" onClick={() => setStep(step - 1)}>
                Back
              </button>
            )}
            <span className="spacer" />
            <button type="button" className="btn btn-primary" onClick={next}>
              Continue
            </button>
          </div>
        )}
        {step === 4 && (
          <div className="wizard-actions">
            <button type="button" className="btn btn-ghost" onClick={() => setStep(3)}>
              Back
            </button>
          </div>
        )}
      </div>
    </Shell>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <>
      <Topbar>
        <strong>List your NGO</strong>
      </Topbar>
      <main className="wizard">{children}</main>
    </>
  );
}

interface StepProps {
  draft: Draft;
  setDraft: (patch: Partial<Draft>) => void;
  errors: Record<string, string>;
}

function FindStep({ draft, setDraft, errors, invited }: StepProps & { invited: boolean }) {
  const [query, setQuery] = useState(draft.record?.name ?? "");
  const [matches, setMatches] = useState<RegistryMatch[] | null>(null);

  useEffect(() => {
    if (draft.record && query === draft.record.name) return;
    if (query.trim().length < 2) {
      setMatches(null);
      return;
    }
    const ctrl = new AbortController();
    const t = setTimeout(() => {
      searchRegistry(query.trim(), ctrl.signal).then(setMatches).catch(() => {});
    }, 250);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [query, draft.record]);

  function pick(r: RegistryMatch) {
    setDraft({ record: r, manual: null, display_name: draft.display_name || r.name });
    setQuery(r.name);
    setMatches(null);
  }

  if (draft.manual) {
    const m = draft.manual;
    const setManual = (patch: Partial<NonNullable<Draft["manual"]>>) => setDraft({ manual: { ...m, ...patch } });
    return (
      <div>
        <h2 style={{ marginBottom: 4 }}>Add your NGO</h2>
        <p className="muted small" style={{ marginBottom: 16 }}>
          Your listing stays hidden from search until your contact is confirmed. An invite from an NGO on the directory, or a short call with the
          Tele-Upchaar team, confirms it.
        </p>
        <Field id="m-name" label="Registered name" hint="As it appears on your registration certificate." error={errors["manual.legal_name"]}>
          <input id="m-name" value={m.legal_name} onChange={(e) => setManual({ legal_name: e.target.value })} />
        </Field>
        <div className="grid-2">
          <Field id="m-type" label="Type" error={errors["manual.entity_type"]}>
            <select id="m-type" value={m.entity_type} onChange={(e) => setManual({ entity_type: e.target.value as EntityType })}>
              {ENTITY_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </Field>
          <Field id="m-state" label="State" error={errors["manual.state_code"]}>
            <select id="m-state" value={m.state_code} onChange={(e) => setManual({ state_code: e.target.value })}>
              <option value="">Choose a state</option>
              {STATES.map((s) => (
                <option key={s.code} value={s.code}>
                  {s.name}
                </option>
              ))}
            </select>
          </Field>
        </div>
        <Field id="m-city" label="City or town" optional>
          <input id="m-city" value={m.city} onChange={(e) => setManual({ city: e.target.value })} />
        </Field>
        <button type="button" className="link-btn small" onClick={() => setDraft({ manual: null })}>
          Search the government records again
        </button>
      </div>
    );
  }

  return (
    <div>
      <h2 style={{ marginBottom: 4 }}>Find your NGO</h2>
      <p className="muted small" style={{ marginBottom: 16 }}>
        Type its registered name. We search NGO Darpan, the government's list of NGOs, so you do not have to type the details.
      </p>
      <Field id="find" label="NGO name" error={errors.registry_record_id}>
        <div className="search-box" style={{ maxWidth: "none" }}>
          <SearchIcon />
          <input
            id="find"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              if (draft.record) setDraft({ record: null });
            }}
            placeholder="For example, Aashray Foundation"
            autoComplete="off"
          />
        </div>
      </Field>

      {draft.record && (
        <div className="notice is-success row">
          <CheckIcon />
          <span>
            <strong>{draft.record.name}</strong> · {[draft.record.city, draft.record.state_name].filter(Boolean).join(", ")}
          </span>
        </div>
      )}

      {matches && !draft.record && (
        <div className="options" role="listbox" aria-label="Matching NGOs">
          {matches.length === 0 && <div className="option-row muted">No match in the government records.</div>}
          {matches.map((r) => {
            const listed = Boolean(r.listed_org_id);
            return (
              <button
                key={r.id}
                type="button"
                role="option"
                aria-selected={false}
                className="option-row"
                disabled={listed && !invited}
                onClick={() => pick(r)}
              >
                <span className="body">
                  <strong>{r.name}</strong>
                  <span className="org-place">
                    {[r.city, r.state_name].filter(Boolean).join(", ")}
                    {r.ngo_type ? ` · ${ENTITY_OPTIONS.find((o) => o.value === entityTypeFor(r.ngo_type))?.label}` : ""}
                  </span>
                </span>
                {listed && <span className="label label-pending">{invited ? "Listed, not confirmed" : "Already listed"}</span>}
              </button>
            );
          })}
        </div>
      )}
      {matches?.some((r) => r.listed_org_id) && !invited && (
        <p className="small muted" style={{ marginTop: 8 }}>
          If your NGO is already listed, ask a colleague on it to send you their teammate link from My NGO.
        </p>
      )}

      <p className="small" style={{ marginTop: 14 }}>
        Not in the list?{" "}
        <button
          type="button"
          className="link-btn"
          onClick={() => setDraft({ record: null, manual: { legal_name: query.trim(), entity_type: "trust", state_code: "", city: "" } })}
        >
          Add it yourself
        </button>
      </p>
    </div>
  );
}

function DetailsStep({ draft, setDraft, errors }: StepProps) {
  return (
    <div>
      <h2 style={{ marginBottom: 16 }}>Your details</h2>
      <Field id="d-name" label="Name to show" hint="What people call your NGO. It can be shorter than the registered name." error={errors.display_name}>
        <input id="d-name" value={draft.display_name} onChange={(e) => setDraft({ display_name: e.target.value })} maxLength={120} />
      </Field>
      <Field id="d-mission" label="What your NGO does" hint="Two or three sentences: who you work with, where, and how." error={errors.mission}>
        <textarea id="d-mission" value={draft.mission} onChange={(e) => setDraft({ mission: e.target.value })} maxLength={1200} />
      </Field>
      <Field id="d-web" label="Website or social page" optional error={errors.website} hint="Start with https://">
        <input id="d-web" type="url" value={draft.website} onChange={(e) => setDraft({ website: e.target.value })} placeholder="https://" />
      </Field>
    </div>
  );
}

function WorkStep({ draft, setDraft, errors }: StepProps) {
  return (
    <div>
      <h2 style={{ marginBottom: 16 }}>What you do</h2>
      <div className={errors.sectors ? "field has-error" : "field"}>
        <span className="field-label">Areas you work in</span>
        <Picker options={SECTORS} value={draft.sectors} onChange={(sectors) => setDraft({ sectors })} label="Areas you work in" />
        {errors.sectors && <p className="error">{errors.sectors}</p>}
      </div>
      <div className="field">
        <span className="field-label">You are open to</span>
        <p className="hint">Other NGOs filter by these.</p>
        <Picker options={OPEN_TO} value={draft.open_to} onChange={(open_to) => setDraft({ open_to })} label="You are open to" />
      </div>
      {draft.open_to.includes("other") && (
        <Field id="w-other" label="Other: what is it?" error={errors.open_to_other}>
          <input id="w-other" value={draft.open_to_other} onChange={(e) => setDraft({ open_to_other: e.target.value })} maxLength={80} />
        </Field>
      )}
      <Field id="w-looking" label="What you are looking for right now" optional hint="One line, for example: Volunteers for health camps in Jaipur in March." error={errors.looking_for}>
        <input id="w-looking" value={draft.looking_for} onChange={(e) => setDraft({ looking_for: e.target.value })} maxLength={200} />
      </Field>
    </div>
  );
}

function ContactStep({ draft, setDraft, errors }: StepProps) {
  const c = draft.contact;
  const setContact = (patch: Partial<Draft["contact"]>) => setDraft({ contact: { ...c, ...patch } });
  const teammate = draft.contact_mode === "teammate";
  return (
    <div>
      <h2 style={{ marginBottom: 4 }}>Contact person</h2>
      <p className="muted small" style={{ marginBottom: 14 }}>
        Other NGOs reach your NGO through this person. Only NGOs whose contacts are confirmed see these details.
      </p>
      <div className="picker" role="radiogroup" aria-label="Who is the contact" style={{ marginBottom: 16 }}>
        <button type="button" className="pick" role="radio" aria-checked={!teammate} aria-pressed={!teammate} onClick={() => setDraft({ contact_mode: "me" })}>
          Me
        </button>
        <button type="button" className="pick" role="radio" aria-checked={teammate} aria-pressed={teammate} onClick={() => setDraft({ contact_mode: "teammate" })}>
          Someone else on my team
        </button>
      </div>
      {teammate && (
        <p className="notice is-info">
          After you publish, you get a link to send them on WhatsApp. When they open it, they add their own details and agree to be the contact.
          Until then, you are the contact.
        </p>
      )}
      <Field id="c-name" label="Your name" error={errors["contact.name"]}>
        <input id="c-name" value={c.name} onChange={(e) => setContact({ name: e.target.value })} autoComplete="name" />
      </Field>
      <Field id="c-role" label="Your role" optional>
        <input id="c-role" value={c.role} onChange={(e) => setContact({ role: e.target.value })} placeholder="Programme lead" />
      </Field>
      <div className="grid-2">
        <Field id="c-phone" label="Phone" optional error={errors["contact.phone"]}>
          <input id="c-phone" type="tel" value={c.phone} onChange={(e) => setContact({ phone: e.target.value })} autoComplete="tel" />
        </Field>
        <Field id="c-wa" label="WhatsApp" optional error={errors["contact.whatsapp"]}>
          <input id="c-wa" type="tel" value={c.whatsapp} onChange={(e) => setContact({ whatsapp: e.target.value })} />
        </Field>
      </div>
      {c.phone && !c.whatsapp && (
        <button type="button" className="link-btn small" onClick={() => setContact({ whatsapp: c.phone })}>
          Use the same number for WhatsApp
        </button>
      )}
    </div>
  );
}

function PublishStep({
  draft,
  consents,
  setConsents,
  errors,
  children,
}: {
  draft: Draft;
  consents: { adult: boolean; contact: boolean };
  setConsents: (c: { adult: boolean; contact: boolean }) => void;
  errors: Record<string, string>;
  children: React.ReactNode;
}) {
  const name = draft.record?.name ?? draft.manual?.legal_name ?? "";
  return (
    <div>
      <h2 style={{ marginBottom: 14 }}>Check and publish</h2>
      <dl className="summary">
        <dt>NGO</dt>
        <dd>
          {draft.display_name} <span className="muted">({name})</span>
        </dd>
        <dt>Areas of work</dt>
        <dd>{draft.sectors.map(sectorLabel).join(", ")}</dd>
        <dt>Open to</dt>
        <dd>{draft.open_to.map((s) => (s === "other" ? draft.open_to_other : openToLabel(s))).join(", ") || "—"}</dd>
        {draft.looking_for && (
          <>
            <dt>Looking for</dt>
            <dd>{draft.looking_for}</dd>
          </>
        )}
        <dt>Contact</dt>
        <dd>
          {draft.contact.name}
          {draft.contact.role ? `, ${draft.contact.role}` : ""}
          {draft.contact_mode === "teammate" ? " (until your teammate accepts)" : ""}
        </dd>
      </dl>

      <div style={{ marginTop: 18 }}>
        <label className="consent">
          <input type="checkbox" checked={consents.adult} onChange={(e) => setConsents({ ...consents, adult: e.target.checked })} />
          <span>
            I am 18 or older, and I accept the{" "}
            <Link to="/terms" target="_blank">
              terms
            </Link>{" "}
            and the{" "}
            <Link to="/privacy" target="_blank">
              privacy notice
            </Link>
            .
          </span>
        </label>
        <label className="consent">
          <input type="checkbox" checked={consents.contact} onChange={(e) => setConsents({ ...consents, contact: e.target.checked })} />
          <span>I agree to show the contact details above to NGOs on the directory whose contacts are confirmed.</span>
        </label>
        {errors.consents && <p className="field error">{errors.consents}</p>}
      </div>
      <div style={{ marginTop: 16 }}>{children}</div>
    </div>
  );
}

function Done({ result, draft }: { result: PublishResponse; draft: Draft }) {
  const { token } = useAuth();
  const [invite, setInvite] = useState<string | null>(null);
  const asked = useRef(false);
  const wantsTeammate = draft.contact_mode === "teammate";

  useEffect(() => {
    if (!wantsTeammate || !token || asked.current) return;
    asked.current = true;
    createInvite(token).then((i) => setInvite(i.url)).catch(() => {});
  }, [wantsTeammate, token]);

  return (
    <Shell>
      <div className="card stack">
        <span className="label label-verified" style={{ alignSelf: "flex-start" }}>
          <CheckIcon size={12} /> Published
        </span>
        <h1>{draft.display_name} is on the directory</h1>
        {result.referral_status && result.referral_status !== "ok" && (
          <p className="notice is-error">Your invite link did not confirm your contact. {REASONS[result.referral_status]}</p>
        )}
        {result.contact_confirmed ? (
          <p className="muted">Your contact is confirmed. Other NGOs can now see your details and reach you, and you can reach them.</p>
        ) : draft.record ? (
          <p className="muted">
            Next, confirm your contact. Until then, others see only the facts from the government record, and you cannot see other NGOs' contact
            details.
          </p>
        ) : (
          <p className="muted">
            Next, confirm your contact. Until then, your listing is hidden from search, and you cannot see other NGOs' contact details.
          </p>
        )}
        {wantsTeammate && (
          <div>
            <h3 style={{ marginBottom: 8 }}>Send this link to your teammate</h3>
            {invite ? (
              <ShareButton url={invite} text={`Join ${draft.display_name} on the Tele-Upchaar NGO Directory as our contact:`} />
            ) : (
              <p className="muted">Making the link…</p>
            )}
            <p className="small muted" style={{ marginTop: 6 }}>
              It works once, for 7 days.
            </p>
          </div>
        )}
        <div className="row">
          <Link className="btn btn-primary" to="/my-ngo">
            {result.contact_confirmed ? "Go to My NGO" : "Confirm your contact"}
          </Link>
          <Link className="btn" to={`/ngo/${result.id}`}>
            See your listing
          </Link>
        </div>
      </div>
    </Shell>
  );
}
