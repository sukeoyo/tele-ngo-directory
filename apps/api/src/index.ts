import { Hono } from "hono";
import { cors } from "hono/cors";
import { secureHeaders } from "hono/secure-headers";
import { OPEN_TO, SECTORS, STATES } from "@tele/shared";
import type { Env } from "./env.js";
import { ngos } from "./routes/ngos.js";
import { listings } from "./routes/listings.js";
import { registry } from "./routes/registry.js";
import { invites, myInvites } from "./routes/invites.js";
import { confirm } from "./routes/confirm.js";
import { me } from "./routes/me.js";
import { DbError } from "./lib/db.js";
import { isDemo } from "./lib/demo.js";

const app = new Hono<{ Bindings: Env }>();

app.use("*", secureHeaders());
app.use("*", async (c, next) => {
  const handler = cors({
    origin: c.env.ALLOWED_ORIGIN?.split(",").map((o) => o.trim()) ?? ["http://localhost:5173"],
    allowHeaders: ["content-type", "authorization"],
    allowMethods: ["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
    maxAge: 86400,
  });
  return handler(c, next);
});

// Demo mode accepts any `demo:<email>` token, so only `npm run dev` (which sets ALLOW_DEMO) may serve it.
app.use("/api/*", async (c, next) => {
  if (isDemo(c.env) && c.env.ALLOW_DEMO !== "true") {
    return c.json({ error: "The directory is not set up yet." }, 503);
  }
  await next();
});

app.get("/health", (c) => c.json({ ok: true, mode: isDemo(c.env) ? "demo" : "live" }));

app.get("/api/taxonomy", (c) => {
  c.header("cache-control", "public, max-age=3600");
  return c.json({ sectors: SECTORS, states: STATES, open_to: OPEN_TO });
});

app.route("/api/ngos", ngos);
app.route("/api/listings", listings);
app.route("/api", registry);
app.route("/api/me/invites", myInvites);
app.route("/api/me/confirm", confirm);
app.route("/api/me", me);
app.route("/api/invites", invites);

app.notFound((c) => c.json({ error: "Not found" }, 404));

app.onError((err, c) => {
  if (err instanceof DbError) {
    // Postgres messages and details can quote a row's contact details, so log only the codes.
    console.error("db error", err.status, err.code);
    return c.json({ error: "Something went wrong reading the directory." }, 502);
  }
  console.error("unhandled", err);
  return c.json({ error: "Something went wrong." }, 500);
});

export default app;
