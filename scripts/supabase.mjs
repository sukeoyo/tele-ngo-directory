// Shared by the admin scripts: settings from the environment or apps/api/.dev.vars, and PostgREST calls.
import { readFileSync } from "node:fs";

export function loadEnv() {
  try {
    for (const line of readFileSync(new URL("../apps/api/.dev.vars", import.meta.url), "utf8").split("\n")) {
      const m = line.match(/^([A-Z_]+)=(.*)$/);
      if (m && !process.env[m[1]]) process.env[m[1]] = m[2].trim();
    }
  } catch {
    /* no .dev.vars: rely on the environment */
  }
  const base = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!base || !key) {
    console.error("Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY first.");
    process.exit(1);
  }
  return { base, key, site: (process.env.SITE_URL ?? "https://directory.teleupchaar.com").replace(/\/$/, "") };
}

/** One PostgREST call with the service role key. Exits with the status on failure. */
export async function rest(env, path, init = {}) {
  const res = await fetch(`${env.base}/rest/v1${path}`, {
    ...init,
    headers: { apikey: env.key, authorization: `Bearer ${env.key}`, "content-type": "application/json", ...(init.headers ?? {}) },
  });
  const text = await res.text();
  if (!res.ok) {
    console.error(`${init.method ?? "GET"} ${path.split("?")[0]} failed with status ${res.status}.`);
    process.exit(1);
  }
  return text ? JSON.parse(text) : null;
}

export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
