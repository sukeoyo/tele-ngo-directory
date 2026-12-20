import { Fragment, useState } from "react";
import { Link } from "react-router-dom";
import type { CollaborationRequest } from "@tele/shared";
import { updateRequest } from "../lib/api.js";
import { useAuth } from "../lib/auth.js";
import { longDate } from "../lib/format.js";
import { useMe } from "../lib/useMe.js";
import { Topbar } from "../components/AppShell.js";
import { NoListing } from "./MyNgoPage.js";

const STATUS: Record<CollaborationRequest["status"], string> = { sent: "New", read: "Read", accepted: "Accepted", declined: "Declined" };

export function RequestsPage() {
  const { token } = useAuth();
  const { me, loading, reload } = useMe();
  const [tab, setTab] = useState<"inbox" | "sent">("inbox");
  const [openId, setOpenId] = useState<string | null>(null);

  if (loading) return null;
  if (!me?.org) return <NoListing title="Requests" />;
  const rows = tab === "inbox" ? me.inbox : me.sent;

  async function open(r: CollaborationRequest) {
    setOpenId(openId === r.id ? null : r.id);
    if (tab === "inbox" && r.status === "sent") {
      await updateRequest(r.id, "read", token!);
      void reload();
    }
  }

  async function answer(r: CollaborationRequest, status: "accepted" | "declined") {
    await updateRequest(r.id, status, token!);
    void reload();
  }

  return (
    <>
      <Topbar>
        <strong>Requests</strong>
      </Topbar>
      <main className="page">
        <div className="row" role="tablist" aria-label="Requests" style={{ marginBottom: 12 }}>
          {(["inbox", "sent"] as const).map((t) => (
            <button key={t} type="button" role="tab" aria-selected={tab === t} className={tab === t ? "btn btn-sm btn-primary" : "btn btn-sm"} onClick={() => setTab(t)}>
              {t === "inbox" ? `Received (${me.inbox.length})` : `Sent (${me.sent.length})`}
            </button>
          ))}
        </div>

        {rows.length === 0 ? (
          <div className="table-wrap empty">
            {tab === "inbox" ? (
              <p>No requests yet. When an NGO writes to you, it shows here and we email your contact.</p>
            ) : (
              <p>
                You have not sent any requests. <Link to="/">Find NGOs</Link> and open one to write to them.
              </p>
            )}
          </div>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th scope="col">{tab === "inbox" ? "From" : "To"}</th>
                  <th scope="col">Subject</th>
                  <th scope="col" className="col-hide">
                    Date
                  </th>
                  <th scope="col">Status</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => {
                  const otherId = tab === "inbox" ? r.from_org_id : r.to_org_id;
                  const otherName = tab === "inbox" ? r.from_org_name : r.to_org_name;
                  return (
                    <Fragment key={r.id}>
                      <tr className="clickable" onClick={() => void open(r)}>
                        <td>
                          <strong>{otherName}</strong>
                        </td>
                        <td>{r.subject}</td>
                        <td className="col-hide">{longDate(r.created_at)}</td>
                        <td>
                          <span className={r.status === "sent" && tab === "inbox" ? "label label-confirmed" : "label label-pending"}>{STATUS[r.status]}</span>
                        </td>
                      </tr>
                      {openId === r.id && (
                        <tr>
                          <td colSpan={4} style={{ background: "#fbfcfe" }}>
                            <p style={{ whiteSpace: "pre-wrap", marginBottom: 10 }}>{r.message}</p>
                            <div className="row">
                              <Link className="btn btn-sm" to={`/ngo/${otherId}`}>
                                Open {otherName}
                              </Link>
                              {tab === "inbox" && r.status !== "accepted" && (
                                <button type="button" className="btn btn-sm btn-primary" onClick={() => void answer(r, "accepted")}>
                                  Accept
                                </button>
                              )}
                              {tab === "inbox" && r.status !== "declined" && (
                                <button type="button" className="btn btn-sm btn-ghost" onClick={() => void answer(r, "declined")}>
                                  Decline
                                </button>
                              )}
                            </div>
                            {tab === "inbox" && (
                              <p className="small muted" style={{ marginTop: 8 }}>
                                Reply by email or WhatsApp from their listing. Accepting tells them you are interested.
                              </p>
                            )}
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </main>
    </>
  );
}
