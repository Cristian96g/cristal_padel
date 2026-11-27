import express from "express";
import session from "express-session";
import MongoStore from "connect-mongo";
import helmet from "helmet";
import { rateLimit } from "express-rate-limit";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { authHandlers, SESSION_IDLE_MS } from "./auth.js";
import { createBookingService } from "./reservations.js";
import { assert } from "./domain.js";
import { healthRouter } from "./health.js";
import {
  createSharedRateLimiter,
  DEFAULT_PUBLIC_RATE_LIMITS,
  normalizedClientIp,
  normalizedPhoneSignal,
  retryAfterSeconds,
} from "./shared-rate-limit.js";

export function createApp({
  client,
  db,
  sessionSecret,
  tokenSecret,
  origins,
  production = false,
  trustProxy = false,
  serveStatic = production,
  now,
  rateLimits = true,
  publicRateLimiting = true,
  publicRateLimits = DEFAULT_PUBLIC_RATE_LIMITS,
  rateLimitSecret = tokenSecret,
  sharedRateLimiter,
}) {
  assert(
    sessionSecret?.length >= 32,
    "SESSION_SECRET debe tener al menos 32 caracteres.",
  );
  assert(
    /^[a-f0-9]{64}$/i.test(tokenSecret || ""),
    "TOKEN_SECRET debe contener 32 bytes hexadecimales.",
  );
  assert(
    /^[a-f0-9]{64}$/i.test(rateLimitSecret || ""),
    "RATE_LIMIT_SECRET debe contener 32 bytes hexadecimales.",
  );
  assert(
    Array.isArray(origins) && origins.length > 0,
    "Configurá APP_ORIGINS.",
  );
  const app = express();
  if (trustProxy) app.set("trust proxy", 1);
  app.disable("x-powered-by");
  app.use(
    helmet({
      contentSecurityPolicy: false,
      strictTransportSecurity: production ? undefined : false,
      referrerPolicy: { policy: "no-referrer" },
    }),
  );
  app.use("/api", (req, res, next) => {
    res.set("Cache-Control", "no-store");
    res.set("CDN-Cache-Control", "no-store");
    res.set("Vercel-CDN-Cache-Control", "no-store");
    next();
  });
  app.use("/api/health", healthRouter(db));
  // Same-origin frontend/proxy. Do not enable permissive CORS for cookie sessions.
  app.use("/api", (req, res, next) => {
    if (!["GET", "HEAD", "OPTIONS"].includes(req.method))
      assert(origins.includes(req.get("Origin")), "Origen no permitido.", 403);
    next();
  });
  app.use(express.json({ limit: "16kb" }));
  app.use("/api", (req, res, next) => {
    if (["POST", "PUT", "PATCH"].includes(req.method))
      assert(
        req.body && typeof req.body === "object" && !Array.isArray(req.body),
        "Se requiere un objeto JSON.",
      );
    next();
  });
  const store = MongoStore.create({
    client,
    dbName: db.databaseName,
    collectionName: "sessions",
    ttl: SESSION_IDLE_MS / 1000,
  });
  app.use(
    "/api",
    session({
      name: "cristal.sid",
      secret: sessionSecret,
      store,
      resave: false,
      saveUninitialized: false,
      rolling: true,
      cookie: {
        httpOnly: true,
        sameSite: "strict",
        secure: production,
        maxAge: SESSION_IDLE_MS,
        path: "/",
      },
    }),
  );
  const limited = (limit, windowMs) =>
    rateLimits
      ? rateLimit({
          windowMs,
          limit,
          standardHeaders: "draft-8",
          legacyHeaders: false,
          message: { error: "Demasiados intentos. Esperá unos minutos." },
        })
      : (req, res, next) => next();
  const sharedLimiter =
    sharedRateLimiter ||
    createSharedRateLimiter({ client, db, secret: rateLimitSecret, now });
  const publicLimit = (operation, buildRules, buildRequestKey) =>
    publicRateLimiting
      ? async (req, res, next) => {
          try {
            const result = await sharedLimiter.consume({
              operation,
              rules: buildRules(req),
              requestKey: buildRequestKey?.(req),
            });
            if (!result.allowed) {
              res.set(
                "Retry-After",
                String(retryAfterSeconds(result.retryAt, now)),
              );
              return res.status(429).json({
                error:
                  "Se alcanzó el límite temporal de solicitudes. Esperá antes de volver a intentar.",
              });
            }
            next();
          } catch {
            res.status(503).json({
              error:
                "La protección del servicio no está disponible temporalmente. Tus datos se conservaron; reintentá más tarde.",
            });
          }
        }
      : (req, res, next) => next();
  const rule = (dimension, subject, limits) => ({
    dimension,
    subject,
    limit: limits.limit,
    windowMs: limits.windowMs,
  });
  const ipRule = (req, limits) => rule("ip", normalizedClientIp(req), limits);
  const retryIdentity = (req) => {
    const key = req.get("Idempotency-Key");
    return typeof key === "string"
      ? `${key}\0${JSON.stringify(req.body || {})}`
      : undefined;
  };
  const booking = createBookingService({ client, db, tokenSecret, now });
  const auth = authHandlers(db, { now, rateLimiter: sharedLimiter });
  app.get("/api/availability", limited(180, 60000), async (req, res) =>
    res.json(
      await booking.availability(req.query.from, Number(req.query.days || 7)),
    ),
  );
  app.post(
    "/api/reservations",
    limited(30, 60000),
    publicLimit(
      "reservation_create",
      (req) => [
        ipRule(req, publicRateLimits.create.ip),
        rule(
          "phone",
          normalizedPhoneSignal(req.body.phone),
          publicRateLimits.create.phone,
        ),
      ],
      retryIdentity,
    ),
    async (req, res) =>
      res
        .status(201)
        .json(await booking.create(req.body, req.get("Idempotency-Key"))),
  );
  // Token in JSON rather than URL prevents it appearing in normal access logs.
  app.post(
    "/api/reservations/lookup",
    limited(30, 60000),
    publicLimit("reservation_lookup", (req) => [
      ipRule(req, publicRateLimits.lookup.ip),
      rule(
        "token",
        String(req.body.token || ""),
        publicRateLimits.lookup.token,
      ),
    ]),
    async (req, res) => res.json(await booking.lookup(req.body.token)),
  );
  app.post(
    "/api/reservations/cancel",
    limited(10, 60000),
    publicLimit(
      "reservation_cancel",
      (req) => [
        ipRule(req, publicRateLimits.cancel.ip),
        rule(
          "token",
          String(req.body.token || ""),
          publicRateLimits.cancel.token,
        ),
      ],
      retryIdentity,
    ),
    async (req, res) =>
      res.json(
        await booking.cancelByPlayer(req.body, req.get("Idempotency-Key")),
      ),
  );
  app.get("/api/auth/session", limited(60, 60000), auth.sessionInfo);
  app.post("/api/auth/login", limited(10, 15 * 60000), auth.csrf, auth.login);
  app.post("/api/auth/logout", auth.csrf, auth.logout);
  app.use("/api/admin", auth.requireAdmin);
  app.use("/api/admin", (req, res, next) =>
    ["GET", "HEAD"].includes(req.method) ? next() : auth.csrf(req, res, next),
  );
  app.get("/api/admin/agenda", async (req, res) =>
    res.json(await booking.availability(req.query.date, 1, true)),
  );
  app.get("/api/admin/reservations", async (req, res) =>
    res.json(await booking.list(req.query)),
  );
  app.get("/api/admin/payments", async (req, res) =>
    res.json(await booking.listPayments(req.query)),
  );
  app.get("/api/admin/history", async (req, res) =>
    res.json(await booking.historyForDate(req.query)),
  );
  app.get("/api/admin/reservations/:id/history", async (req, res) =>
    res.json(await booking.history(req.params.id)),
  );
  app.get("/api/admin/reservations/:id/note", async (req, res) =>
    res.json(await booking.getNote(req.params.id)),
  );
  app.put("/api/admin/reservations/:id/note", async (req, res) =>
    res.json(await booking.updateNote(req.params.id, req.body, req.actor)),
  );
  app.post("/api/admin/reservations/:id/private-access", async (req, res) => {
    res.set("Cache-Control", "no-store, private");
    res.json(
      await booking.rotatePrivateAccess(
        req.params.id,
        req.body,
        req.get("Idempotency-Key"),
        req.actor,
      ),
    );
  });
  app.post("/api/admin/reservations/:id/attendance", async (req, res) =>
    res.json(
      await booking.updateAttendance(
        req.params.id,
        req.body,
        req.get("Idempotency-Key"),
        req.actor,
      ),
    ),
  );
  app.get("/api/admin/reservations/:id/payments", async (req, res) =>
    res.json(await booking.getPayments(req.params.id)),
  );
  app.post("/api/admin/reservations/:id/payments", async (req, res) =>
    res
      .status(201)
      .json(
        await booking.recordPayment(
          req.params.id,
          req.body,
          req.get("Idempotency-Key"),
          req.actor,
        ),
      ),
  );
  app.post(
    "/api/admin/reservations/:id/payments/:paymentId/void",
    async (req, res) =>
      res.json(
        await booking.voidPayment(
          req.params.id,
          req.params.paymentId,
          req.body,
          req.get("Idempotency-Key"),
          req.actor,
        ),
      ),
  );
  app.post("/api/admin/reservations", async (req, res) =>
    res
      .status(201)
      .json(
        await booking.create(
          req.body,
          req.get("Idempotency-Key"),
          req.actor,
          true,
        ),
      ),
  );
  app.post("/api/admin/reservations/:id/cancel", async (req, res) =>
    res.json(await booking.cancel(req.params.id, req.body.reason, req.actor)),
  );
  app.post("/api/admin/reservations/:id/reschedule", async (req, res) =>
    res.json(
      await booking.reschedule(
        req.params.id,
        req.body,
        req.get("Idempotency-Key"),
        req.actor,
      ),
    ),
  );
  app.post("/api/admin/recurring-series/preview", async (req, res) =>
    res.json(await booking.previewRecurring(req.body)),
  );
  app.post("/api/admin/recurring-series", async (req, res) =>
    res
      .status(201)
      .json(
        await booking.createRecurring(
          req.body,
          req.get("Idempotency-Key"),
          req.actor,
        ),
      ),
  );
  app.get(
    "/api/admin/recurring-series/:id/cancellation-preview",
    async (req, res) =>
      res.json(
        await booking.recurringCancellationPreview(req.params.id, req.query),
      ),
  );
  app.post("/api/admin/recurring-series/:id/cancel", async (req, res) =>
    res.json(
      await booking.cancelRecurring(
        req.params.id,
        req.body,
        req.get("Idempotency-Key"),
        req.actor,
      ),
    ),
  );
  app.post("/api/admin/blocks", async (req, res) =>
    res.status(201).json(await booking.block(req.body, req.actor)),
  );
  app.post("/api/admin/blocks/batch", async (req, res) =>
    res
      .status(201)
      .json(
        await booking.batchBlock(
          req.body,
          req.get("Idempotency-Key"),
          req.actor,
        ),
      ),
  );
  app.post("/api/admin/blocks/batch/unblock", async (req, res) =>
    res.json(
      await booking.batchUnblock(
        req.body,
        req.get("Idempotency-Key"),
        req.actor,
      ),
    ),
  );
  app.post("/api/admin/blocks/:id/unblock", async (req, res) =>
    res.json(await booking.unblock(req.params.id, req.actor)),
  );
  app.put("/api/admin/configuration", async (req, res) =>
    res.json(await booking.configure(req.body, req.actor)),
  );
  app.use("/api", (req, res) =>
    res.status(404).json({ error: "Ruta no encontrada." }),
  );
  if (serveStatic) {
    const dist = fileURLToPath(new URL("../dist/", import.meta.url));
    app.use(express.static(dist));
    app.get("/{*path}", (req, res) =>
      res.sendFile(path.join(dist, "index.html")),
    );
  }
  app.use((error, req, res, next) => {
    const status = error.status || 500;
    if (status === 429 && error.retryAfter)
      res.set("Retry-After", String(error.retryAfter));
    if (status >= 500)
      console.error("API error:", error.name, error.code || "");
    res.status(status).json({
      error:
        status >= 500
          ? "No pudimos completar la operación. Reintentá con los mismos datos."
          : error.message,
      ...(error.details ? { details: error.details } : {}),
    });
  });
  return { app, store };
}
