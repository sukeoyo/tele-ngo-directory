import { describe, expect, it } from "vitest";
import { call, useFreshStore } from "./helpers.js";

describe("smoke", () => {
  useFreshStore();
  it("search answers in demo mode", async () => {
    const res = await call("/api/ngos");
    expect(res.status).toBe(200);
    const body = (await res.json()) as { results: unknown[] };
    expect(body.results.length).toBeGreaterThan(0);
  });
});
