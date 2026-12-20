import { beforeEach } from "vitest";
import app from "../src/index.js";
import type { Env } from "../src/env.js";
import { resetDemoStore } from "../src/lib/demo.js";

const BASE_ENV: Env = { PAN_PROVIDER: "mock", ALLOWED_ORIGIN: "http://localhost:5173", ALLOW_DEMO: "true" };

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
