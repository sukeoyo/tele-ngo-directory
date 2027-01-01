import type { NgoSummary } from "@tele/shared";
import { initials, openToLabel, place, sectorLabel } from "../lib/format.js";
import { Chips, TrustLabels } from "./Labels.js";

export function ResultsTable({ rows, selectedId, onOpen }: { rows: NgoSummary[]; selectedId?: string; onOpen: (id: string) => void }) {
  return (
    <div className="table-wrap">
      <table className="table">
        <thead>
          <tr>
            <th scope="col">NGO</th>
            <th scope="col" className="col-hide">
              Areas of work
            </th>
            <th scope="col" className="col-hide">
              Open to
            </th>
            <th scope="col" className="col-hide">
              Trust
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} className={r.id === selectedId ? "clickable selected" : "clickable"} onClick={() => onOpen(r.id)}>
              <td>
                <div className="org-cell">
                  <span className="avatar" aria-hidden="true">
                    {initials(r.display_name)}
                  </span>
                  <span>
                    <a
                      href={`/ngo/${r.id}`}
                      className="org-name"
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        onOpen(r.id);
                      }}
                    >
                      {r.display_name}
                    </a>
                    <span className="org-place">{place(r)}</span>
                    <span className="show-sm">
                      <TrustLabels verified={r.verified_ngo} confirmed={r.contact_confirmed} compact />
                    </span>
                  </span>
                </div>
              </td>
              <td className="col-hide">
                <Chips items={r.sectors} label={sectorLabel} max={2} />
              </td>
              <td className="col-hide">
                <Chips items={r.open_to} label={openToLabel} max={2} />
              </td>
              <td className="col-hide">
                <TrustLabels verified={r.verified_ngo} confirmed={r.contact_confirmed} compact />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
