/** What an NGO is open to. A fixed list with Other, so search can match offers exactly. */
export const OPEN_TO = [
  { slug: "collaborations", label: "Collaborations" },
  { slug: "volunteers", label: "Volunteers" },
  { slug: "partnerships", label: "Partnerships" },
  { slug: "implementation-partner", label: "Implementation partner" },
  { slug: "referrals", label: "Referrals" },
  { slug: "knowledge-sharing", label: "Knowledge sharing" },
  { slug: "joint-funding", label: "Joint funding bids" },
  { slug: "training", label: "Training" },
  { slug: "equipment", label: "Equipment and supplies" },
  { slug: "venue", label: "Venue or space" },
  { slug: "technology", label: "Technology" },
  { slug: "research", label: "Research and data" },
  { slug: "other", label: "Other" },
] as const;

export type OpenToSlug = (typeof OPEN_TO)[number]["slug"];
export const OPEN_TO_SLUGS = OPEN_TO.map((o) => o.slug) as [OpenToSlug, ...OpenToSlug[]];
