import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import type { SearchResponse } from "@tele/shared";
import { searchNgos } from "../lib/api.js";
import { useAuth } from "../lib/auth.js";
import { Topbar } from "../components/AppShell.js";
import { FilterPanel, NO_FILTERS, filterCount, type Filters } from "../components/FilterPanel.js";
import { FilterIcon, PlusIcon, SearchIcon } from "../components/Icons.js";
import { ProfilePanel } from "../components/ProfilePanel.js";
import { ResultsTable } from "../components/ResultsTable.js";

const PAGE = 20;

function readFilters(p: URLSearchParams): Filters {
  return {
    sectors: p.getAll("sectors"),
    open_to: p.getAll("open_to"),
    state: p.get("state") ?? "",
    verified_ngo: p.get("verified_ngo") === "true",
    confirmed: p.get("confirmed") === "true",
  };
}

function writeParams(q: string, f: Filters, page: number): URLSearchParams {
  const p = new URLSearchParams();
  if (q) p.set("q", q);
  for (const s of f.sectors) p.append("sectors", s);
  for (const t of f.open_to) p.append("open_to", t);
  if (f.state) p.set("state", f.state);
  if (f.verified_ngo) p.set("verified_ngo", "true");
  if (f.confirmed) p.set("confirmed", "true");
  if (page > 1) p.set("page", String(page));
  return p;
}

/** Search on the left, the selected NGO in a side panel. The address holds the query, filters and NGO. */
export function SearchPage() {
  const { id } = useParams();
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const { session } = useAuth();

  const q = params.get("q") ?? "";
  const filters = useMemo(() => readFilters(params), [params]);
  const page = Math.max(Number(params.get("page") ?? 1), 1);

  const [text, setText] = useState(q);
  const [data, setData] = useState<SearchResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [filtersOpen, setFiltersOpen] = useState(false);

  // Typing updates the address after a short pause.
  useEffect(() => {
    if (text === q) return;
    const t = setTimeout(() => setParams(writeParams(text.trim(), filters, 1), { replace: true }), 300);
    return () => clearTimeout(t);
  }, [text, q, filters, setParams]);

  useEffect(() => {
    const ctrl = new AbortController();
    setError(null);
    searchNgos({ q, ...filters, state: filters.state || undefined, limit: PAGE, offset: (page - 1) * PAGE }, ctrl.signal)
      .then(setData)
      .catch((err: unknown) => {
        if (!ctrl.signal.aborted) setError(err instanceof Error ? err.message : "Search failed.");
      });
    return () => ctrl.abort();
  }, [q, filters, page]);

  const qs = params.toString();
  const open = useCallback((ngoId: string) => navigate(`/ngo/${ngoId}${qs ? `?${qs}` : ""}`), [navigate, qs]);
  const close = useCallback(() => navigate(`/${qs ? `?${qs}` : ""}`), [navigate, qs]);
  const setFilters = (f: Filters) => setParams(writeParams(q, f, 1));
  const setPage = (n: number) => setParams(writeParams(q, filters, n));

  const total = data?.total ?? 0;
  const from = total ? (page - 1) * PAGE + 1 : 0;
  const to = Math.min(page * PAGE, total);
  const active = filterCount(filters);

  return (
    <>
      <Topbar>
        <div className="search-box">
          <SearchIcon />
          <label className="sr-only" htmlFor="search">
            Search NGOs
          </label>
          <input
            id="search"
            type="search"
            placeholder="Search by name, place or what they do"
            value={text}
            onChange={(e) => setText(e.target.value)}
            autoComplete="off"
          />
        </div>
        <span className="spacer hide-sm" />
        {!session && (
          <Link to="/list" className="btn btn-primary" aria-label="List your NGO">
            <PlusIcon /> <span className="hide-sm">List your NGO</span>
          </Link>
        )}
      </Topbar>

      <div className="workspace">
        <FilterPanel value={filters} onChange={setFilters} open={filtersOpen} onClose={() => setFiltersOpen(false)} />

        <section className="results" aria-live="polite" aria-busy={!data && !error}>
          <div className="results-head">
            <span>
              {data ? (
                <>
                  <strong>{total.toLocaleString("en-IN")}</strong> {total === 1 ? "NGO" : "NGOs"}
                  {active > 0 && ` · ${active} ${active === 1 ? "filter" : "filters"}`}
                </>
              ) : (
                "Searching…"
              )}
            </span>
            <button type="button" className="btn btn-sm filters-toggle" onClick={() => setFiltersOpen(true)}>
              <FilterIcon size={14} /> Filters{active > 0 ? ` (${active})` : ""}
            </button>
          </div>

          {error && <p className="notice is-error">{error}</p>}

          {data && data.results.length === 0 && (
            <div className="table-wrap empty">
              <p>No NGOs match that.</p>
              {(q || active > 0) && (
                <button
                  type="button"
                  className="link-btn"
                  onClick={() => {
                    setText("");
                    setParams(writeParams("", NO_FILTERS, 1));
                  }}
                >
                  Clear the search and filters
                </button>
              )}
            </div>
          )}

          {data && data.results.length > 0 && <ResultsTable rows={data.results} selectedId={id} onOpen={open} />}

          {total > PAGE && (
            <div className="pager">
              <span>
                {from}–{to} of {total.toLocaleString("en-IN")}
              </span>
              <button type="button" className="btn btn-sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>
                Previous
              </button>
              <button type="button" className="btn btn-sm" disabled={to >= total} onClick={() => setPage(page + 1)}>
                Next
              </button>
            </div>
          )}
        </section>
      </div>

      {id && <ProfilePanel id={id} onClose={close} />}
    </>
  );
}
