import { beforeEach } from "vitest";
import app from "../src/index.js";
import type { Env } from "../src/env.js";
import { demoRows, resetDemoStore } from "../src/lib/demo.js";

const BASE_ENV: Env = { ALLOWED_ORIGIN: "http://localhost:5173", ALLOW_DEMO: "true" };

export function call(path: string, init: RequestInit = {}, env: Partial<Env> = {}): Promise<Response> {
  return Promise.resolve(app.request(path, init, { ...BASE_ENV, ...env }));
}

export const demoToken = (email: string) => `Bearer demo:${email}`;

export function json(body: unknown, token?: string): RequestInit {
  return {
    method: "POST",
    headers: { "content-type": "application/json", ...(token ? { authorization: token } : {}) },
    body: JSON.stringify(body),
  };
}

export function useFreshStore() {
  beforeEach(() => resetDemoStore());
}

export function registryId(name: string): string {
  const row = demoRows("registry_records").find((r) => r.name === name);
  if (!row) throw new Error(`No sample registry record named ${name}`);
  return row.id as string;
}

export function publishBody(over: Record<string, unknown> = {}) {
  return {
    display_name: "Aarogya",
    mission: "We run health camps and referral support for families in rural Rajasthan.",
    website: "https://aarogya.example.org",
    sectors: ["health"],
    open_to: ["volunteers", "collaborations"],
    looking_for: "Volunteers for health camps in Jaipur",
    contact: { name: "Priya Sharma", role: "Programme lead", phone: "98765 43210", whatsapp: "98765 43210" },
    confirm_adult: true,
    contact_consent: true,
    ...over,
  };
}

/** Publishes a listing as `email` and returns the response body. */
export async function publish(email: string, over: Record<string, unknown> = {}) {
  const res = await call("/api/listings", json(publishBody(over), demoToken(email)));
  return { status: res.status, body: (await res.json()) as Record<string, unknown> };
}
