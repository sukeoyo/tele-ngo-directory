import { useState, type FormEvent } from "react";
import { Dialog } from "./Dialog.js";
import { Field } from "./Field.js";
import { formsEnabled, mailTeam, sendToTeam } from "../lib/web3forms.js";
import { TEAM_EMAIL } from "../lib/format.js";

/** Feedback to the team, or a report about one listing when `listing` is given. */
export function FeedbackDialog({ onClose, listing }: { onClose: () => void; listing?: { id: string; name: string } }) {
  const [message, setMessage] = useState("");
  const [reply, setReply] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "sent" | "failed">("idle");
  const subject = listing ? `Report: ${listing.name}` : "Feedback on the NGO Directory";

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (message.trim().length < 5) return;
    setState("sending");
    const ok = await sendToTeam(subject, {
      message: message.trim(),
      reply_to: reply.trim(),
      ...(listing ? { listing_id: listing.id, listing_name: listing.name } : {}),
      page: window.location.href,
    });
    setState(ok ? "sent" : "failed");
  }

  return (
    <Dialog title={listing ? "Report this listing" : "Send feedback"} onClose={onClose}>
      {state === "sent" ? (
        <div className="stack">
          <p>Thank you. The Tele-Upchaar team will read it.</p>
          <button type="button" className="btn" onClick={onClose}>
            Close
          </button>
        </div>
      ) : (
        <form onSubmit={submit}>
          <Field id="fb-message" label={listing ? "What is wrong with this listing?" : "What should we know?"}>
            <textarea id="fb-message" value={message} onChange={(e) => setMessage(e.target.value)} maxLength={2000} required />
          </Field>
          <Field id="fb-reply" label="Where can we reply?" optional hint="An email or phone number.">
            <input id="fb-reply" value={reply} onChange={(e) => setReply(e.target.value)} maxLength={120} />
          </Field>
          {(state === "failed" || !formsEnabled) && (
            <p className="notice is-warn">
              {formsEnabled ? "That did not send. " : ""}You can email us at{" "}
              <a href={mailTeam(subject, message)}>{TEAM_EMAIL}</a>.
            </p>
          )}
          <div className="row">
            <button type="submit" className="btn btn-primary" disabled={!formsEnabled || state === "sending"}>
              {state === "sending" ? "Sending…" : "Send"}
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
