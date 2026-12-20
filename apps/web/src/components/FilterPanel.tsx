import { useState } from "react";
import { OPEN_TO, SECTORS, STATES } from "@tele/shared";
import { CloseIcon } from "./Icons.js";

export interface Filters {
  sectors: string[];
  open_to: string[];
  state: string;
  verified_ngo: boolean;
  confirmed: boolean;
}

export const NO_FILTERS: Filters = { sectors: [], open_to: [], state: "", verified_ngo: false, confirmed: false };

export const filterCount = (f: Filters) =>
  f.sectors.length + f.open_to.length + (f.state ? 1 : 0) + (f.verified_ngo ? 1 : 0) + (f.confirmed ? 1 : 0);

function Section({ title, count, open = false, children }: { title: string; count: number; open?: boolean; children: React.ReactNode }) {
  return (
    <details className="filter-section" open={open || count > 0}>
      <summary>
        {title}
        {count > 0 && <span className="count">{count}</span>}
      </summary>
      <div className="filter-options">{children}</div>
    </details>
  );
}

function Checks({ options, value, onChange }: { options: readonly { slug: string; label: string }[]; value: string[]; onChange: (v: string[]) => void }) {
  return (
    <>
      {options.map((o) => (
        <label key={o.slug} className="check">
          <input
            type="checkbox"
            checked={value.includes(o.slug)}
            onChange={(e) => onChange(e.target.checked ? [...value, o.slug] : value.filter((v) => v !== o.slug))}
          />
          {o.label}
        </label>
      ))}
    </>
  );
}

export function FilterPanel({ value, onChange, open, onClose }: { value: Filters; onChange: (f: Filters) => void; open: boolean; onClose: () => void }) {
  const [allSectors, setAllSectors] = useState(false);
  const sectors = allSectors ? SECTORS : SECTORS.slice(0, 8);
  const set = (patch: Partial<Filters>) => onChange({ ...value, ...patch });

  return (
    <aside className={open ? "filters open" : "filters"} aria-label="Filters">
      <div className="filters-head">
        <strong>Filters</strong>
        <span className="row">
          {filterCount(value) > 0 && (
            <button type="button" className="link-btn small" onClick={() => onChange(NO_FILTERS)}>
              Clear all
            </button>
          )}
          {open && (
            <button type="button" className="icon-btn" onClick={onClose} aria-label="Close filters">
              <CloseIcon />
            </button>
          )}
        </span>
      </div>

      <Section title="Trust" count={(value.verified_ngo ? 1 : 0) + (value.confirmed ? 1 : 0)} open>
        <label className="check">
          <input type="checkbox" checked={value.verified_ngo} onChange={(e) => set({ verified_ngo: e.target.checked })} />
          Verified NGO
        </label>
        <label className="check">
          <input type="checkbox" checked={value.confirmed} onChange={(e) => set({ confirmed: e.target.checked })} />
          Contact confirmed
        </label>
      </Section>

      <Section title="Open to" count={value.open_to.length} open>
        <Checks options={OPEN_TO} value={value.open_to} onChange={(open_to) => set({ open_to })} />
      </Section>

      <Section title="Areas of work" count={value.sectors.length}>
        <Checks options={sectors} value={value.sectors} onChange={(s) => set({ sectors: s })} />
        {!allSectors && (
          <button type="button" className="link-btn small" onClick={() => setAllSectors(true)}>
            Show all {SECTORS.length}
          </button>
        )}
      </Section>

      <Section title="State" count={value.state ? 1 : 0}>
        <label className="sr-only" htmlFor="filter-state">
          State
        </label>
        <select id="filter-state" value={value.state} onChange={(e) => set({ state: e.target.value })}>
          <option value="">Any state</option>
          {STATES.map((s) => (
            <option key={s.code} value={s.code}>
              {s.name}
            </option>
          ))}
        </select>
      </Section>
    </aside>
  );
}
