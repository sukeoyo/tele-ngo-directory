import { useState } from "react";
import { ShareIcon } from "./Icons.js";

/** A link to pass on: the phone's share sheet when there is one, WhatsApp, and copy. */
export function ShareButton({ url, text }: { url: string; text: string }) {
  const [copied, setCopied] = useState(false);
  const canShare = typeof navigator !== "undefined" && typeof navigator.share === "function";

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* the field stays selectable */
    }
  }

  return (
    <div className="stack">
      <div className="copy-box">
        <label className="sr-only" htmlFor={`share-${url}`}>
          Link
        </label>
        <input id={`share-${url}`} readOnly value={url} onFocus={(e) => e.target.select()} />
        <button type="button" className="btn" onClick={() => void copy()}>
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
      <div className="row">
        <a className="btn btn-whatsapp" href={`https://wa.me/?text=${encodeURIComponent(`${text} ${url}`)}`} target="_blank" rel="noopener noreferrer">
          Send on WhatsApp
        </a>
        {canShare && (
          <button type="button" className="btn" onClick={() => void navigator.share({ text, url }).catch(() => {})}>
            <ShareIcon /> Share
          </button>
        )}
      </div>
    </div>
  );
}
