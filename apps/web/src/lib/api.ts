import type {
  AcceptInviteInput,
  CollaborationRequest,
  ContactInput,
  InviteInfo,
  JoinInfo,
  MeResponse,
  NgoProfile,
  PublishInput,
  PublishResponse,
  RegistryMatch,
  SearchInput,
  SearchResponse,
  UpdateListingInput,
} from "@tele/shared";

const BASE = import.meta.env.VITE_API_URL ?? "";

export interface Issue {
  field: string;
  message: string;
}

export class ApiError extends Error {
  constructor(message: string, readonly status: number, readonly issues: Issue[] = [], readonly body: Record<string, unknown> = {}) {
    super(message);
  }
  get fieldErrors(): Record<string, string> {
    return Object.fromEntries(this.issues.map((i) => [i.field, i.message]));
  }
}

function normaliseIssues(raw: unknown): Issue[] {
  if (!Array.isArray(raw)) return [];
  return raw.map((i: { field?: string; path?: (string | number)[]; message?: string }) => ({
    field: i.field ?? (i.path ?? []).join("."),
    message: i.message ?? "Invalid value",
  }));
}

async function json<T>(path: string, init: RequestInit = {}, token?: string): Promise<T> {
  const headers: Record<string, string> = { "content-type": "application/json" };
  if (token) headers.authorization = `Bearer ${token}`;
  const res = await fetch(`${BASE}${path}`, { ...init, headers: { ...headers, ...(init.headers as Record<string, string> | undefined) } });
  const body: unknown = await res.json().catch(() => null);
  if (!res.ok) {
    const obj = body && typeof body === "object" ? (body as Record<string, unknown>) : {};
    const message = typeof obj.error === "string" ? obj.error : "Could not reach the directory. Check your connection and try again.";
    throw new ApiError(message, res.status, normaliseIssues(obj.issues), obj);
  }
  return body as T;
}

const post = (body: unknown): RequestInit => ({ method: "POST", body: JSON.stringify(body) });

export function searchNgos(input: Partial<SearchInput>, signal?: AbortSignal): Promise<SearchResponse> {
  const params = new URLSearchParams();
  if (input.q) params.set("q", input.q);
  if (input.state) params.set("state", input.state);
  if (input.verified_ngo) params.set("verified_ngo", "true");
  if (input.confirmed) params.set("confirmed", "true");
  if (input.limit) params.set("limit", String(input.limit));
  if (input.offset) params.set("offset", String(input.offset));
  for (const s of input.sectors ?? []) params.append("sectors", s);
  for (const t of input.open_to ?? []) params.append("open_to", t);
  return json<SearchResponse>(`/api/ngos?${params}`, { signal });
}

export const getNgo = (id: string, token?: string) => json<NgoProfile>(`/api/ngos/${encodeURIComponent(id)}`, {}, token);

export const searchRegistry = (q: string, signal?: AbortSignal) =>
  json<RegistryMatch[]>(`/api/registry?q=${encodeURIComponent(q)}`, { signal });

export const getJoin = (code: string) => json<JoinInfo>(`/api/join/${encodeURIComponent(code)}`);

export const publishListing = (input: PublishInput, token: string) => json<PublishResponse>("/api/listings", post(input), token);

export const contactNgo = (id: string, input: ContactInput, token: string) =>
  json<{ id: string; message: string }>(`/api/ngos/${encodeURIComponent(id)}/contact`, post(input), token);

export const endorseNgo = (id: string, note: string, token: string) =>
  json<{ ok: true }>(`/api/ngos/${encodeURIComponent(id)}/endorse`, post({ note }), token);

export const unendorseNgo = (id: string, token: string) =>
  json<{ ok: true }>(`/api/ngos/${encodeURIComponent(id)}/endorse`, { method: "DELETE" }, token);

export const getMe = (token: string) => json<MeResponse>("/api/me", {}, token);

export const updateMe = (patch: UpdateListingInput, token: string) =>
  json<{ ok: true }>("/api/me", { method: "PATCH", body: JSON.stringify(patch) }, token);

export const updateRequest = (id: string, status: CollaborationRequest["status"], token: string) =>
  json<{ ok: true }>(`/api/me/requests/${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify({ status }) }, token);

export const removeReferral = (orgId: string, token: string) =>
  json<{ ok: true }>(`/api/me/referrals/${encodeURIComponent(orgId)}`, { method: "DELETE" }, token);

export const createInvite = (token: string) => json<{ url: string; expires_at: string }>("/api/me/invites", { method: "POST" }, token);

export const getInvite = (inviteToken: string) => json<InviteInfo>(`/api/invites/${encodeURIComponent(inviteToken)}`);

export const acceptInvite = (inviteToken: string, input: AcceptInviteInput, token: string) =>
  json<{ ok: true; organization_id: string }>(`/api/invites/${encodeURIComponent(inviteToken)}/accept`, post(input), token);

export const sendEmailCode = (token: string) => json<{ sent_to: string }>("/api/me/confirm/email-code", { method: "POST" }, token);

export const verifyEmailCode = (code: string, token: string) =>
  json<{ contact_confirmed: true }>("/api/me/confirm/email-code/verify", post({ code }), token);
