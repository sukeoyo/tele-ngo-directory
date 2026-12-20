#!/usr/bin/env node
// Loads a government NGO list into registry_records, updating rows that are already there.
//
//   node scripts/import-registry.mjs <file.csv> --source darpan
//
// Reads SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY from the environment or apps/api/.dev.vars.
// Expects NGO Darpan's columns: unique_id, ngo_name, ngo_email, city_of_registration,
// state_of_registration, registration_name, type_of_ngo, registration_number, field_of_work.
// Check the licence of the file before you load it.

import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const SOURCES = new Set(["darpan", "mca", "fcra"]);
const BATCH = 500;

/** Parses CSV text with a header row into objects. Handles quotes, escaped quotes and line breaks in fields. */
export function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') {
        field += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else field += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") {
      row.push(field);
      field = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else field += ch;
  }
  if (field !== "" || row.length) {
    row.push(field);
    rows.push(row);
  }
  const [header, ...body] = rows.filter((r) => r.some((cell) => cell.trim() !== ""));
  if (!header) return [];
  const keys = header.map((h) => h.trim());
  return body.map((r) => Object.fromEntries(keys.map((k, i) => [k, r[i] ?? ""])));
}

const text = (v) => {
  const t = String(v ?? "").trim();
  return t === "" ? null : t;
};

/** One registry_records row from a Darpan-style CSV row, or null when it has no id or name. */
export function toRecord(row, source) {
  const source_id = text(row.unique_id);
  const name = text(row.ngo_name);
  if (!source_id || !name) return null;
  return {
    source,
    source_id,
    name,
    email: text(row.ngo_email)?.toLowerCase() ?? null,
    city: text(row.city_of_registration),
    district: text(row.district),
    state_name: text(row.state_of_registration),
    registration_authority: text(row.registration_name),
    ngo_type: text(row.type_of_ngo),
    registration_number: text(row.registration_number),
    fields_of_work: (text(row.field_of_work) ?? "").split(",").map((f) => f.trim()).filter(Boolean),
  };
}

function loadEnv() {
  try {
    for (const line of readFileSync(new URL("../apps/api/.dev.vars", import.meta.url), "utf8").split("\n")) {
      const m = line.match(/^([A-Z_]+)=(.*)$/);
      if (m && !process.env[m[1]]) process.env[m[1]] = m[2].trim();
    }
  } catch {
    /* no .dev.vars: rely on the environment */
  }
}

async function main() {
  const [file, flag, source] = process.argv.slice(2);
  if (!file || flag !== "--source" || !SOURCES.has(source)) {
    console.error("Usage: node scripts/import-registry.mjs <file.csv> --source darpan|mca|fcra");
    process.exit(1);
  }
  loadEnv();
  const base = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!base || !key) {
    console.error("Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY first.");
    process.exit(1);
  }

  const records = parseCsv(readFileSync(file, "utf8")).map((r) => toRecord(r, source)).filter(Boolean);
  const now = new Date().toISOString();
  let done = 0;
  for (let i = 0; i < records.length; i += BATCH) {
    const batch = records.slice(i, i + BATCH).map((r) => ({ ...r, refreshed_at: now }));
    const res = await fetch(`${base}/rest/v1/registry_records?on_conflict=source,source_id`, {
      method: "POST",
      headers: {
        apikey: key,
        authorization: `Bearer ${key}`,
        "content-type": "application/json",
        prefer: "resolution=merge-duplicates,return=minimal",
      },
      body: JSON.stringify(batch),
    });
    if (!res.ok) {
      console.error(`Batch starting at row ${i + 1} failed with status ${res.status}.`);
      process.exit(1);
    }
    done += batch.length;
    process.stdout.write(`\r${done} of ${records.length} records loaded`);
  }
  console.log(`\nDone. ${records.length} records from ${source}.`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
