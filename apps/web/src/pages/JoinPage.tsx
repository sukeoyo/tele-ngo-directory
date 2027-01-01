import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import type { JoinInfo } from "@tele/shared";
import { getJoin } from "../lib/api.js";
import { saveReferral } from "../lib/draft.js";
import { Topbar } from "../components/AppShell.js";

/** Why a referral link cannot be used, for a person who opened or used it. */
export const REASONS: Record<Exclude<JoinInfo["status"], "ok">, string> = {
  used_up: "This invite link has been used as many times as it can be.",
  not_open: "This invite link does not work yet. NGOs can invite others 30 days after they join.",
  unknown: "This invite link does not work.",
};

/** /join/:code — an NGO's referral link. Keeps the code for the sign-up that follows. */
export function JoinPage() {
  const { code = "" } = useParams();
  const [info, setInfo] = useState<JoinInfo | null>(null);

  useEffect(() => {
    getJoin(code)
      .then((i) => {
        setInfo(i);
        if (i.status === "ok" && i.referrer) saveReferral({ code, referrer: i.referrer });
      })
      .catch(() => setInfo({ referrer: null, status: "unknown" }));
  }, [code]);

  return (
    <>
      <Topbar>
        <strong>Invitation</strong>
      </Topbar>
      <main className="page page-narrow">
        {!info && <p className="muted">Checking the link…</p>}
        {info?.status === "ok" && (
          <div className="card stack">
            <h1>{info.referrer} invited your NGO to the Tele-Upchaar NGO Directory</h1>
            <p className="muted">
              NGOs use the directory to find each other and work together. With this invite, your contact is confirmed as soon as you publish.
            </p>
            <div>
              <Link to="/list" className="btn btn-primary">
                List your NGO
              </Link>
            </div>
          </div>
        )}
        {info && info.status !== "ok" && (
          <div className="card stack">
            <h1>This link cannot be used</h1>
            <p className="muted">{REASONS[info.status]} Ask the NGO that sent it for a new one, or list your NGO without it.</p>
            <div>
              <Link to="/list" className="btn">
                List your NGO
              </Link>
            </div>
          </div>
        )}
      </main>
    </>
  );
}
