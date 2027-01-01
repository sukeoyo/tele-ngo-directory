import { test } from "node:test";
import assert from "node:assert/strict";
import { parseCsv, toRecord } from "./import-registry.mjs";

test("parseCsv reads quoted fields with commas, quotes and line breaks", () => {
  const rows = parseCsv('a,b,c\n1,"two, too","say ""hi"""\n3,"line\nbreak",\r\n');
  assert.deepEqual(rows, [
    { a: "1", b: "two, too", c: 'say "hi"' },
    { a: "3", b: "line\nbreak", c: "" },
  ]);
});

test("toRecord maps a Darpan row", () => {
  const record = toRecord(
    {
      unique_id: "UP/2021/0291277",
      ngo_name: "  DigiSwasthya Foundation ",
      ngo_email: "Info@Example.org",
      city_of_registration: "Khalilabad",
      state_of_registration: "Uttar Pradesh",
      registration_name: "Registrar of Companies",
      type_of_ngo: "Private Sector Companies (Sec 8/25)",
      registration_number: "U85300UP2021NPL146867",
      field_of_work: "Health & Family Welfare, Rural Development & Poverty Alleviation",
    },
    "darpan",
  );
  assert.deepEqual(record, {
    source: "darpan",
    source_id: "UP/2021/0291277",
    name: "DigiSwasthya Foundation",
    email: "info@example.org",
    city: "Khalilabad",
    district: null,
    state_name: "Uttar Pradesh",
    registration_authority: "Registrar of Companies",
    ngo_type: "Private Sector Companies (Sec 8/25)",
    registration_number: "U85300UP2021NPL146867",
    fields_of_work: ["Health & Family Welfare", "Rural Development & Poverty Alleviation"],
  });
});

test("toRecord skips a row without an id or a name", () => {
  assert.equal(toRecord({ unique_id: "", ngo_name: "X" }, "darpan"), null);
  assert.equal(toRecord({ unique_id: "A/1", ngo_name: " " }, "darpan"), null);
});
