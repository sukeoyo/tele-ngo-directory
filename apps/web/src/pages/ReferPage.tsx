import { useState } from "react";
import { Link } from "react-router-dom";
import { REFERRAL_CAP } from "@tele/shared";
import { removeReferral } from "../lib/api.js";
import { useAuth } from "../lib/auth.js";
import { longDate } from "../lib/format.js";
import { useMe } from "../lib/useMe.js";
import { Topbar } from "../components/AppShell.js";
import { Dialog } from "../components/Dialog.js";
import { TrustLabels } from "../components/Labels.js";
import { ShareButton } from "../components/ShareButton.js";
import { NoListing } from "./MyNgoPage.js";

export function ReferPage() {
  const { token } = useAuth();
  const { me, loading, reload } = useMe();
  const [removing, setRemoving] = useState<{ id: string; name: string } | null>(null);

  if (loading) return null;
  if (!me?.org) return <NoListing title="Refer an NGO" />;
  const org = me.org;
  const ref = org.referral;
  const opensLater = ref && new Date(ref.opens_at).getTime() > Date.now();

  async function confirmRemove() {
    if (!removing) return;
    await removeReferral(removing.id, token!);
    setRemoving(null);
    void reload();
  }

  return (
    <>
      <Topbar>
        <strong>Refer an NGO</strong>
      </Topbar>
      <main className="page">
        <div className="page-head">
          <div>
            <h1>Refer an NGO</h1>
            <p>Send your link to NGOs you know and trust. Their contact is confirmed as soon as they list themselves.</p>
          </div>
        </div>

        {!ref ? (
          <div className="card stack">
            <p>You can refer other NGOs once your own contact is confirmed.</p>
            <div>
              <Link className="btn" to="/my-ngo">
                Confirm your contact
              </Link>
            </div>
          </div>
        ) : (
          <>
            <section className="card">
              <div className="card-head">
                <h2>Your link</h2>
                <span className="small muted">{ref.uses_left === null ? "No limit" : `${ref.uses_left} of ${REFERRAL_CAP} uses left`}</span>
              </div>
              {opensLater && (
                <p className="notice is-info">
                  Your link starts working on {longDate(ref.opens_at)}. NGOs can refer others 30 days after they join.
                </p>
              )}
              <ShareButton url={ref.url} text={`${org.display_name} invites you to list your NGO on the Tele-Upchaar NGO Directory:`} />
              <p className="small muted" style={{ marginTop: 10 }}>
                Your NGO's name shows as "Referred by {org.display_name}" on every listing that joins through it. Only send it to NGOs you can vouch for.
              </p>
            </section>

            <section className="card">
              <div className="card-head">
                <h2>NGOs you referred</h2>
              </div>
              {ref.referred.length === 0 ? (
                <p className="muted">None yet.</p>
              ) : (
                <div className="table-wrap">
                  <table className="table">
                    <thead>
                      <tr>
                        <th scope="col">NGO</th>
                        <th scope="col" className="col-hide">
                          Joined
                        </th>
                        <th scope="col">Contact</th>
                        <th scope="col">
                          <span className="sr-only">Actions</span>
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {ref.referred.map((r) => (
                        <tr key={r.id}>
                          <td>
                            <Link to={`/ngo/${r.id}`} className="org-name">
                              {r.display_name}
                            </Link>
                          </td>
                          <td className="col-hide">{longDate(r.created_at)}</td>
                          <td>
                            <TrustLabels verified={false} confirmed={r.contact_confirmed} />
                          </td>
                          <td style={{ textAlign: "right" }}>
                            <button type="button" className="btn btn-sm btn-ghost btn-danger" onClick={() => setRemoving({ id: r.id, name: r.display_name })}>
                              Remove
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </>
        )}
      </main>

      {removing && (
        <Dialog title={`Remove ${removing.name}?`} onClose={() => setRemoving(null)}>
          <p className="muted" style={{ marginBottom: 14 }}>
            Use this if someone you do not know used your link. If your link is how {removing.name} confirmed its contact, it loses that
            confirmation. The removed use still counts.
          </p>
          <div className="row">
            <button type="button" className="btn btn-primary" onClick={() => void confirmRemove()}>
              Remove
            </button>
            <button type="button" className="btn btn-ghost" onClick={() => setRemoving(null)}>
              Cancel
            </button>
          </div>
        </Dialog>
      )}
    </>
  );
}
