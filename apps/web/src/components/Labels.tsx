import { CheckIcon } from "./Icons.js";

/** The two trust facts, kept apart: the NGO matched a government record; the person showed they belong. */
export function TrustLabels({ verified, confirmed, compact = false }: { verified: boolean; confirmed: boolean; compact?: boolean }) {
  return (
    <span className="labels">
      {verified && (
        <span className="label label-verified" title="Found in a government record of NGOs">
          <CheckIcon size={12} /> Verified NGO
        </span>
      )}
      {confirmed ? (
        <span className="label label-confirmed" title="The person who listed it showed they belong to it">
          Contact confirmed
        </span>
      ) : (
        !compact && <span className="label label-pending">Contact not yet confirmed</span>
      )}
    </span>
  );
}

/** Chips with a "+N" for the rest. */
export function Chips({ items, max = 3, label }: { items: string[]; max?: number; label: (s: string) => string }) {
  if (items.length === 0) return <span className="muted">—</span>;
  const shown = items.slice(0, max);
  const rest = items.length - shown.length;
  return (
    <span className="chips">
      {shown.map((s) => (
        <span key={s} className="chip">
          {label(s)}
        </span>
      ))}
      {rest > 0 && (
        <span className="chip chip-more" title={items.slice(max).map(label).join(", ")}>
          +{rest}
        </span>
      )}
    </span>
  );
}

/** Toggle buttons for picking several tags. */
export function Picker({
  options,
  value,
  onChange,
  label,
}: {
  options: readonly { slug: string; label: string }[];
  value: string[];
  onChange: (next: string[]) => void;
  label: string;
}) {
  const toggle = (slug: string) => onChange(value.includes(slug) ? value.filter((v) => v !== slug) : [...value, slug]);
  return (
    <div className="picker" role="group" aria-label={label}>
      {options.map((o) => (
        <button key={o.slug} type="button" className="pick" aria-pressed={value.includes(o.slug)} onClick={() => toggle(o.slug)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}
