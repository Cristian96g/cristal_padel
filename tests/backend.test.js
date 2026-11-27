import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { ObjectId } from "mongodb";
import request from "supertest";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import { connectDatabase, initializeDatabase } from "../server/database.js";
import { createAdmin } from "../server/auth.js";
import { createApp } from "../server/app.js";
import { clubNow, decryptToken } from "../server/domain.js";
import { createSharedRateLimiter } from "../server/shared-rate-limit.js";

let replica, client, db, app, admin, csrf, tokenSecret, adminPassword;
const origin = "http://localhost:5175";
const date = "2030-06-15";
const payload = (overrides = {}) => ({
  date,
  courtId: 1,
  start: 480,
  duration: 90,
  name: "Jugador de prueba",
  phone: "2966123456",
  ...overrides,
});
const book = (body, key = randomUUID()) =>
  request(app)
    .post("/api/reservations")
    .set("Origin", origin)
    .set("Idempotency-Key", key)
    .send(body);
const adminPost = (path, body) =>
  admin
    .post("/api/admin" + path)
    .set("Origin", origin)
    .set("X-CSRF-Token", csrf)
    .send(body);
const adminReschedule = (id, body, key = randomUUID()) =>
  admin
    .post(`/api/admin/reservations/${id}/reschedule`)
    .set("Origin", origin)
    .set("X-CSRF-Token", csrf)
    .set("Idempotency-Key", key)
    .send(body);
const adminBatch = (path, body, key = randomUUID()) =>
  admin
    .post(`/api/admin/blocks/batch${path}`)
    .set("Origin", origin)
    .set("X-CSRF-Token", csrf)
    .set("Idempotency-Key", key)
    .send(body);
const adminRecurring = (path, body, key = randomUUID()) =>
  admin
    .post(`/api/admin/recurring-series${path}`)
    .set("Origin", origin)
    .set("X-CSRF-Token", csrf)
    .set("Idempotency-Key", key)
    .send(body);
const adminPayment = (reservationId, path, body, key = randomUUID()) =>
  admin
    .post(`/api/admin/reservations/${reservationId}/payments${path}`)
    .set("Origin", origin)
    .set("X-CSRF-Token", csrf)
    .set("Idempotency-Key", key)
    .send(body);
const adminAttendance = (reservationId, body, key = randomUUID()) =>
  admin
    .post(`/api/admin/reservations/${reservationId}/attendance`)
    .set("Origin", origin)
    .set("X-CSRF-Token", csrf)
    .set("Idempotency-Key", key)
    .send(body);
const adminRotateAccess = (
  reservationId,
  expectedAccessRevision,
  key = randomUUID(),
) =>
  admin
    .post(`/api/admin/reservations/${reservationId}/private-access`)
    .set("Origin", origin)
    .set("X-CSRF-Token", csrf)
    .set("Idempotency-Key", key)
    .send({ expectedAccessRevision });
const adminPut = (path, body) =>
  admin
    .put("/api/admin" + path)
    .set("Origin", origin)
    .set("X-CSRF-Token", csrf)
    .send(body);
before(
  async () => {
    replica = await MongoMemoryReplSet.create({
      replSet: { count: 1 },
      binary: { version: "7.0.24", downloadDir: ".mongodb-binaries" },
    });
    ({ client, db } = await connectDatabase(replica.getUri(), "cristal_test"));
    tokenSecret = randomBytes(32).toString("hex");
    ({ app } = createApp({
      client,
      db,
      sessionSecret: randomBytes(32).toString("hex"),
      tokenSecret,
      origins: [origin],
      now: () => new Date("2030-06-14T12:00:00Z"),
      rateLimits: false,
      publicRateLimiting: false,
    }));
    adminPassword = randomBytes(24).toString("hex");
    await createAdmin(db, "test@example.invalid", adminPassword);
    admin = request.agent(app);
    const session = await admin.get("/api/auth/session");
    const login = await admin
      .post("/api/auth/login")
      .set("Origin", origin)
      .set("X-CSRF-Token", session.body.csrf)
      .send({ email: "test@example.invalid", password: adminPassword });
    assert.equal(login.status, 200);
    csrf = login.body.csrf;
  },
  { timeout: 240000 },
);
after(async () => {
  await client?.close();
  await replica?.stop();
});

test("actualiza únicamente la descripción persistida de ambas canchas", async () => {
  const originalCourts = await db
    .collection("courts")
    .find({ _id: { $in: [1, 2] } })
    .sort({ _id: 1 })
    .toArray();
  try {
    await db
      .collection("courts")
      .updateMany(
        { _id: { $in: [1, 2] } },
        { $set: { type: "Descripción anterior" } },
      );
    await initializeDatabase(client, db);
    const updatedCourts = await db
      .collection("courts")
      .find({ _id: { $in: [1, 2] } })
      .sort({ _id: 1 })
      .toArray();
    assert.deepEqual(
      updatedCourts.map(({ type }) => type),
      ["Cancha cerrada y techada", "Cancha cerrada y techada"],
    );
    for (let index = 0; index < updatedCourts.length; index += 1) {
      const { type: _previousType, ...before } = originalCourts[index];
      const { type: _updatedType, ...after } = updatedCourts[index];
      assert.deepEqual(after, before);
    }
  } finally {
    for (const court of originalCourts)
      await db.collection("courts").replaceOne({ _id: court._id }, court);
  }
});

test("login limita fallos entre instancias y la sesión tiene vencimiento absoluto", async () => {
  let current = new Date("2030-06-14T12:00:00Z");
  const securityConfig = {
    client,
    db,
    sessionSecret: randomBytes(32).toString("hex"),
    tokenSecret,
    origins: [origin],
    now: () => current,
    rateLimits: false,
  };
  const { app: securityAppA } = createApp(securityConfig);
  const { app: securityAppB } = createApp(securityConfig);
  const agentA = request.agent(securityAppA);
  const agentB = request.agent(securityAppB);
  const sessionA = await agentA.get("/api/auth/session");
  const sessionB = await agentB.get("/api/auth/session");
  const failedLogin = (agent, csrfToken) =>
    agent
      .post("/api/auth/login")
      .set("Origin", origin)
      .set("X-CSRF-Token", csrfToken)
      .send({ email: "test@example.invalid", password: "incorrect-password" });
  const firstFailure = await failedLogin(agentA, sessionA.body.csrf);
  const unknownAccount = await agentB
    .post("/api/auth/login")
    .set("Origin", origin)
    .set("X-CSRF-Token", sessionB.body.csrf)
    .send({ email: "unknown@example.invalid", password: "incorrect-password" });
  assert.equal(firstFailure.status, 401);
  assert.equal(unknownAccount.status, 401);
  assert.equal(unknownAccount.body.error, firstFailure.body.error);

  for (let attempt = 2; attempt <= 5; attempt += 1)
    assert.equal(
      (
        await failedLogin(
          attempt % 2 ? agentA : agentB,
          attempt % 2 ? sessionA.body.csrf : sessionB.body.csrf,
        )
      ).status,
      401,
    );
  assert.equal((await failedLogin(agentB, sessionB.body.csrf)).status, 429);
  assert.equal((await failedLogin(agentA, sessionA.body.csrf)).status, 429);
  const storedAttempts = await db
    .collection("rateLimitCounters")
    .find({ operation: "admin_login" })
    .toArray();
  assert.ok(storedAttempts.length >= 2);
  assert.doesNotMatch(
    JSON.stringify(storedAttempts),
    /test@example\.invalid|incorrect-password|127\.0\.0\.1/,
  );

  current = new Date(current.getTime() + 16 * 60 * 1000);
  assert.equal((await failedLogin(agentA, sessionA.body.csrf)).status, 401);
  const login = await agentA
    .post("/api/auth/login")
    .set("Origin", origin)
    .set("X-CSRF-Token", sessionA.body.csrf)
    .send({ email: "test@example.invalid", password: adminPassword });
  assert.equal(login.status, 200);
  assert.equal((await agentA.get("/api/admin/agenda")).status, 200);

  current = new Date(current.getTime() + 24 * 60 * 60 * 1000);
  assert.equal((await agentA.get("/api/admin/agenda")).status, 401);
  const expired = await agentA.get("/api/auth/session");
  assert.equal(expired.status, 200);
  assert.equal(expired.body.authenticated, false);
  assert.equal(typeof expired.body.csrf, "string");
});

test("API privada evita caché compartida y configura la cookie de producción", async () => {
  const { app: productionApp } = createApp({
    client,
    db,
    sessionSecret: randomBytes(32).toString("hex"),
    tokenSecret,
    origins: [origin],
    production: true,
    trustProxy: true,
    rateLimits: false,
  });
  const session = await request(productionApp)
    .get("/api/auth/session")
    .set("X-Forwarded-Proto", "https");
  assert.equal(session.status, 200);
  assert.equal(session.headers["cache-control"], "no-store");
  assert.equal(session.headers["cdn-cache-control"], "no-store");
  assert.equal(session.headers["vercel-cdn-cache-control"], "no-store");
  const setCookie = session.headers["set-cookie"]?.[0] || "";
  assert.match(setCookie, /^cristal\.sid=/);
  assert.match(setCookie, /; Path=\//);
  assert.match(setCookie, /; HttpOnly/);
  assert.match(setCookie, /; Secure/);
  assert.match(setCookie, /; SameSite=Strict/);
  assert.doesNotMatch(setCookie, /; Domain=/);
});

test("limitador público es compartido, atómico, idempotente, temporal y fail-closed", async () => {
  const limitDb = client.db("cristal_rate_limit_test");
  await limitDb.dropDatabase();
  await initializeDatabase(client, limitDb);
  await limitDb.collection("settings").updateOne(
    { _id: "club" },
    {
      $set: {
        playerCancellation: { configured: true, enabled: true, minHours: 0 },
      },
    },
  );
  let current = new Date("2030-06-14T12:00:00Z");
  const limiterSecret = randomBytes(32).toString("hex");
  const limits = {
    create: {
      ip: { limit: 1, windowMs: 60 * 60 * 1000 },
      phone: { limit: 10, windowMs: 60 * 60 * 1000 },
    },
    lookup: {
      ip: { limit: 1, windowMs: 60 * 60 * 1000 },
      token: { limit: 10, windowMs: 60 * 60 * 1000 },
    },
    cancel: {
      ip: { limit: 1, windowMs: 60 * 60 * 1000 },
      token: { limit: 10, windowMs: 60 * 60 * 1000 },
    },
  };
  const config = {
    client,
    db: limitDb,
    sessionSecret: randomBytes(32).toString("hex"),
    tokenSecret,
    rateLimitSecret: limiterSecret,
    origins: [origin],
    now: () => current,
    rateLimits: false,
    publicRateLimits: limits,
  };
  const { app: firstInstance } = createApp(config);
  const { app: secondInstance } = createApp(config);
  const createThrough = (target, start, key, phone = "2966123456") =>
    request(target)
      .post("/api/reservations")
      .set("Origin", origin)
      .set("Idempotency-Key", key)
      .send(payload({ date: "2030-06-16", start, phone }));
  const concurrentKeys = [randomUUID(), randomUUID()];
  const concurrent = await Promise.all([
    createThrough(firstInstance, 480, concurrentKeys[0]),
    createThrough(secondInstance, 570, concurrentKeys[1]),
  ]);
  assert.deepEqual(concurrent.map(({ status }) => status).sort(), [201, 429]);
  const rejected = concurrent.find(({ status }) => status === 429);
  const rejectedIndex = concurrent.findIndex(({ status }) => status === 429);
  assert.match(rejected.headers["retry-after"], /^\d+$/);
  assert.match(rejected.body.error, /límite temporal/i);
  const firstCreated = concurrent.find(({ status }) => status === 201);

  current = new Date(current.getTime() + 61 * 60 * 1000);
  const expiredDecisionRetry = await createThrough(
    secondInstance,
    rejectedIndex === 0 ? 480 : 570,
    concurrentKeys[rejectedIndex],
  );
  assert.equal(expiredDecisionRetry.status, 201);

  current = new Date(current.getTime() + 61 * 60 * 1000);
  const retryKey = randomUUID();
  const original = await createThrough(firstInstance, 660, retryKey);
  const retry = await createThrough(secondInstance, 660, retryKey);
  assert.equal(original.status, 201);
  assert.equal(retry.status, 201);
  assert.equal(retry.body.code, original.body.code);
  assert.equal(
    await limitDb
      .collection("reservations")
      .countDocuments({ code: original.body.code }),
    1,
  );
  assert.equal(
    (await createThrough(firstInstance, 750, randomUUID())).status,
    429,
  );

  current = new Date(current.getTime() + 61 * 60 * 1000);
  assert.equal(
    (await createThrough(secondInstance, 840, randomUUID())).status,
    201,
  );
  const counters = await limitDb
    .collection("rateLimitCounters")
    .find({})
    .toArray();
  const charges = await limitDb
    .collection("rateLimitCharges")
    .find({})
    .toArray();
  const stored = JSON.stringify([...counters, ...charges]);
  assert.doesNotMatch(stored, /2966123456|127\.0\.0\.1/);
  assert.doesNotMatch(stored, new RegExp(firstCreated.body.token));
  assert.ok(
    counters.every(({ expiresAt, createdAt }) => expiresAt > createdAt),
  );

  const firstLookup = await request(firstInstance)
    .post("/api/reservations/lookup")
    .set("Origin", origin)
    .send({ token: firstCreated.body.token });
  assert.equal(firstLookup.status, 200);
  const secondLookup = await request(secondInstance)
    .post("/api/reservations/lookup")
    .set("Origin", origin)
    .send({ token: firstCreated.body.token });
  assert.equal(secondLookup.status, 429);
  assert.match(secondLookup.headers["retry-after"], /^\d+$/);

  current = new Date(current.getTime() + 61 * 60 * 1000);
  const cancellationKey = randomUUID();
  const cancellationBody = {
    token: original.body.token,
    expectedRevision: original.body.revision,
    reason: "Cambio de planes",
  };
  const cancel = () =>
    request(firstInstance)
      .post("/api/reservations/cancel")
      .set("Origin", origin)
      .set("Idempotency-Key", cancellationKey)
      .send(cancellationBody);
  assert.equal((await cancel()).status, 200);
  assert.equal((await cancel()).status, 200);
  const otherCancellation = await request(secondInstance)
    .post("/api/reservations/cancel")
    .set("Origin", origin)
    .set("Idempotency-Key", randomUUID())
    .send(cancellationBody);
  assert.equal(otherCancellation.status, 429);

  const phoneLimits = {
    ...limits,
    create: {
      ip: { limit: 10, windowMs: 60 * 60 * 1000 },
      phone: { limit: 1, windowMs: 60 * 60 * 1000 },
    },
  };
  const { app: trustedProxyApp } = createApp({
    ...config,
    trustProxy: true,
    publicRateLimits: phoneLimits,
  });
  const firstPhone = await request(trustedProxyApp)
    .post("/api/reservations")
    .set("Origin", origin)
    .set("X-Forwarded-For", "198.51.100.10")
    .set("Idempotency-Key", randomUUID())
    .send(payload({ date: "2030-06-16", start: 1020, phone: "2966 123-456" }));
  const repeatedPhone = await request(trustedProxyApp)
    .post("/api/reservations")
    .set("Origin", origin)
    .set("X-Forwarded-For", "198.51.100.11")
    .set("Idempotency-Key", randomUUID())
    .send(payload({ date: "2030-06-16", start: 1110, phone: "(2966) 123456" }));
  assert.equal(firstPhone.status, 201);
  assert.equal(repeatedPhone.status, 429);

  const finalRateData = JSON.stringify([
    ...(await limitDb.collection("rateLimitCounters").find({}).toArray()),
    ...(await limitDb.collection("rateLimitCharges").find({}).toArray()),
  ]);
  assert.doesNotMatch(finalRateData, new RegExp(firstCreated.body.token));
  assert.doesNotMatch(finalRateData, new RegExp(original.body.token));
  assert.doesNotMatch(finalRateData, /2966123456|2966 123-456|198\.51\.100/);

  const realLimiter = createSharedRateLimiter({
    client,
    db: limitDb,
    secret: limiterSecret,
    now: () => current,
  });
  const { app: unavailableStoreApp } = createApp({
    ...config,
    sharedRateLimiter: {
      ...realLimiter,
      consume: async () => {
        throw Error("simulated store failure");
      },
    },
  });
  const beforeFailure = await limitDb
    .collection("reservations")
    .countDocuments();
  assert.equal(
    (await createThrough(unavailableStoreApp, 930, randomUUID())).status,
    503,
  );
  assert.equal(
    await limitDb.collection("reservations").countDocuments(),
    beforeFailure,
  );
  assert.equal(
    (
      await request(unavailableStoreApp)
        .post("/api/reservations/lookup")
        .set("Origin", origin)
        .send({ token: firstCreated.body.token })
    ).status,
    503,
  );
  const activeBeforeFailure = await limitDb
    .collection("reservations")
    .findOne({ code: firstCreated.body.code });
  assert.equal(
    (
      await request(unavailableStoreApp)
        .post("/api/reservations/cancel")
        .set("Origin", origin)
        .set("Idempotency-Key", randomUUID())
        .send({
          token: firstCreated.body.token,
          expectedRevision: firstCreated.body.revision,
          reason: "No debe ejecutarse",
        })
    ).status,
    503,
  );
  assert.equal(
    (
      await limitDb
        .collection("reservations")
        .findOne({ code: firstCreated.body.code })
    ).active,
    activeBeforeFailure.active,
  );
  const limitAdminPassword = randomBytes(24).toString("hex");
  await createAdmin(limitDb, "rate-admin@example.invalid", limitAdminPassword);
  const limitAdmin = request.agent(unavailableStoreApp);
  const anonymousSession = await limitAdmin.get("/api/auth/session");
  const loggedIn = await limitAdmin
    .post("/api/auth/login")
    .set("Origin", origin)
    .set("X-CSRF-Token", anonymousSession.body.csrf)
    .send({
      email: "rate-admin@example.invalid",
      password: limitAdminPassword,
    });
  assert.equal(loggedIn.status, 200);
  assert.equal(
    (await limitAdmin.get("/api/admin/agenda?date=2030-06-16")).status,
    200,
  );
});

test("reserva pública visible en agenda, persistencia y consulta privada mínima", async () => {
  const created = await book(payload());
  assert.equal(created.status, 201);
  assert.equal(created.body.total, 32000);
  assert.equal(created.body.status, "confirmed");
  const agenda = await admin.get("/api/admin/agenda?date=" + date);
  assert.equal(agenda.status, 200);
  assert.equal(agenda.body.reservations[0].code, created.body.code);
  assert.equal(agenda.body.reservations[0].phone, "2966123456");
  assert.equal(agenda.body.days[0].courts[0].slots[0].status, "reserved");
  const fresh = await request(app).get("/api/availability?from=" + date);
  assert.equal(fresh.body.days[0].courts[0].slots[0].status, "reserved");
  assert.equal(fresh.body.reservations, undefined);
  const lookup = await request(app)
    .post("/api/reservations/lookup")
    .set("Origin", origin)
    .send({ token: created.body.token });
  assert.equal(lookup.body.code, created.body.code);
  assert.equal(lookup.body.phone, undefined);
  assert.equal(lookup.body.name, undefined);
  const codeOnly = await request(app)
    .post("/api/reservations/lookup")
    .set("Origin", origin)
    .send({ token: created.body.code });
  assert.equal(codeOnly.status, 404);
  const secondConnection = await connectDatabase(
    replica.getUri(),
    "cristal_test",
  );
  assert.equal(
    await secondConnection.db
      .collection("reservations")
      .countDocuments({ code: created.body.code }),
    1,
  );
  await secondConnection.client.close();
});
test("dos solicitudes simultáneas producen una sola reserva", async () => {
  const results = await Promise.all([
    book(payload({ start: 570 })),
    book(payload({ start: 570 })),
  ]);
  assert.deepEqual(results.map((r) => r.status).sort(), [201, 409]);
  assert.equal(
    await db.collection("reservations").countDocuments({ date, start: 570 }),
    1,
  );
});
test("reintentos concurrentes y posteriores recuperan misma referencia y token", async () => {
  const key = randomUUID(),
    body = payload({ start: 660 });
  const results = await Promise.all([book(body, key), book(body, key)]);
  assert.deepEqual(
    results.map((r) => r.status),
    [201, 201],
  );
  assert.deepEqual(results[0].body, results[1].body);
  assert.deepEqual((await book(body, key)).body, results[0].body);
  assert.equal(
    await db.collection("reservations").countDocuments({ date, start: 660 }),
    1,
  );
  assert.equal((await book({ ...body, phone: "2966999999" }, key)).status, 409);
});
test("mismo horario disponible en otra cancha", async () => {
  assert.equal((await book(payload({ courtId: 2 }))).status, 201);
  assert.equal(
    await db.collection("reservations").countDocuments({ date, start: 480 }),
    2,
  );
});
test("reprogramación atómica conserva identidad, actualiza consultas y detecta concurrencia", async () => {
  const originalDate = "2030-06-16";
  const created = await book(payload({ date: originalDate, start: 480 }));
  assert.equal(created.status, 201);
  const original = await db
    .collection("reservations")
    .findOne({ code: created.body.code });
  const originalTokenHash = original.tokenHash;
  const key = randomUUID();
  const firstChange = {
    date: originalDate,
    courtId: 2,
    start: 570,
    duration: 90,
    expectedRevision: 0,
  };
  const changed = await adminReschedule(original._id, firstChange, key);
  assert.equal(changed.status, 200);
  assert.equal(changed.body.code, created.body.code);
  assert.equal(changed.body.total, 36000);
  const stored = await db
    .collection("reservations")
    .findOne({ _id: original._id });
  assert.equal(stored.courtId, 2);
  assert.equal(stored.start, 570);
  assert.equal(stored.revision, 1);
  assert.equal(stored.tokenHash, originalTokenHash);
  assert.equal(stored.name, original.name);
  assert.equal(stored.phone, original.phone);

  const availability = await request(app).get(
    `/api/availability?from=${originalDate}&days=1`,
  );
  assert.equal(
    availability.body.days[0].courts[0].slots.find((slot) => slot.start === 480)
      .status,
    "free",
  );
  assert.equal(
    availability.body.days[0].courts[1].slots.find((slot) => slot.start === 570)
      .status,
    "reserved",
  );
  const lookup = await request(app)
    .post("/api/reservations/lookup")
    .set("Origin", origin)
    .send({ token: created.body.token });
  assert.equal(lookup.body.courtId, 2);
  assert.equal(lookup.body.start, 570);
  assert.equal(lookup.body.total, 36000);

  assert.equal(
    (await adminReschedule(original._id, firstChange, key)).status,
    200,
  );
  let audit = await admin.get(
    `/api/admin/reservations/${original._id}/history`,
  );
  assert.deepEqual(
    audit.body.map((item) => item.action),
    ["created", "rescheduled"],
  );
  assert.equal(audit.body[1].actor.email, "test@example.invalid");
  assert.equal(audit.body[1].details.before.total, 32000);
  assert.equal(audit.body[1].details.after.total, 36000);

  assert.equal(
    (await book(payload({ date: originalDate, start: 660 }))).status,
    201,
  );
  const conflict = await adminReschedule(original._id, {
    date: originalDate,
    courtId: 1,
    start: 660,
    duration: 90,
    expectedRevision: 1,
  });
  assert.equal(conflict.status, 409);
  assert.deepEqual(
    await db
      .collection("reservations")
      .findOne({ _id: original._id }, { projection: { courtId: 1, start: 1 } }),
    { _id: original._id, courtId: 2, start: 570 },
  );

  const concurrent = await Promise.all([
    adminReschedule(original._id, {
      date: "2030-06-17",
      courtId: 1,
      start: 480,
      duration: 90,
      expectedRevision: 1,
    }),
    adminReschedule(original._id, {
      date: "2030-06-17",
      courtId: 2,
      start: 480,
      duration: 90,
      expectedRevision: 1,
    }),
  ]);
  assert.deepEqual(
    concurrent.map((response) => response.status).sort(),
    [200, 409],
  );
  const finalRecord = await db
    .collection("reservations")
    .findOne({ _id: original._id });
  assert.equal(finalRecord.date, "2030-06-17");
  assert.equal(finalRecord.start, 480);
  assert.equal(finalRecord.revision, 2);
  assert.equal(finalRecord.tokenHash, originalTokenHash);
  audit = await admin.get(`/api/admin/reservations/${original._id}/history`);
  assert.equal(
    audit.body.filter((item) => item.action === "rescheduled").length,
    2,
  );

  const startedId = new ObjectId();
  await db.collection("reservations").insertOne({
    _id: startedId,
    date: "2030-06-14",
    courtId: 1,
    court: "Cancha 1",
    start: 480,
    end: 570,
    duration: 90,
    total: 32000,
    name: "Turno iniciado",
    phone: "2966000000",
    code: "CRP-INICIADO",
    status: "confirmed",
    active: true,
    revision: 0,
    tokenHash: randomBytes(32).toString("hex"),
    idempotencyKey: randomBytes(32).toString("hex"),
    createdAt: new Date(),
    updatedAt: new Date(),
  });
  assert.equal(
    (
      await adminReschedule(startedId, {
        date: "2030-06-18",
        courtId: 1,
        start: 480,
        duration: 90,
        expectedRevision: 0,
      })
    ).status,
    409,
  );
  await db.collection("reservations").deleteOne({ _id: startedId });
});
test("cancelación libera turno y conserva autor e historial", async () => {
  const record = await db
    .collection("reservations")
    .findOne({ date, start: 480, courtId: 1 });
  assert.equal(
    (
      await adminPost(`/reservations/${record._id}/cancel`, {
        reason: "Solicitado por jugador",
      })
    ).status,
    200,
  );
  assert.equal((await book(payload())).status, 201);
  const old = await db.collection("reservations").findOne({ _id: record._id });
  assert.equal(old.active, false);
  assert.equal(old.cancelledBy.email, "test@example.invalid");
  assert.equal(
    (
      await adminReschedule(record._id, {
        date: "2030-06-18",
        courtId: 1,
        start: 480,
        duration: 90,
        expectedRevision: 0,
      })
    ).status,
    409,
  );
  const audit = await admin.get(
    `/api/admin/reservations/${record._id}/history`,
  );
  assert.deepEqual(
    audit.body.map((a) => a.action),
    ["created", "cancelled"],
  );
});
test("listado administrativo busca y filtra todas las reservas sin exponer tokens", async () => {
  const cancelled = await db
    .collection("reservations")
    .findOne({ status: "cancelled", courtId: 1 });
  const exact = await admin.get(
    `/api/admin/reservations?search=${cancelled.code}&from=${date}&to=${date}&status=cancelled&courtId=1`,
  );
  assert.equal(exact.status, 200);
  assert.equal(exact.body.total, 1);
  assert.equal(exact.body.items[0].code, cancelled.code);
  for (const privateField of [
    "tokenHash",
    "tokenCipher",
    "idempotencyKey",
    "fingerprint",
  ])
    assert.equal(exact.body.items[0][privateField], undefined);

  const byPhone = await admin.get(
    "/api/admin/reservations?search=2966123456&pageSize=2&page=1",
  );
  assert.equal(byPhone.status, 200);
  assert.ok(byPhone.body.total >= 4);
  assert.equal(byPhone.body.items.length, 2);
  assert.ok(
    (await admin.get("/api/admin/reservations?search=jugador%20de%20prueba"))
      .body.total >= 4,
  );
  const secondPage = await admin.get(
    "/api/admin/reservations?search=2966123456&pageSize=2&page=2",
  );
  assert.equal(secondPage.status, 200);
  assert.equal(
    new Set(
      [...byPhone.body.items, ...secondPage.body.items].map((item) => item._id),
    ).size,
    byPhone.body.items.length + secondPage.body.items.length,
  );
  assert.equal(
    (await admin.get("/api/admin/reservations?from=2030-06-16&to=2030-06-15"))
      .status,
    400,
  );
});
test("notas internas validan concurrencia, registran historial y no se exponen públicamente", async () => {
  const noteDate = "2030-06-20";
  const created = await book(payload({ date: noteDate, start: 480 }));
  assert.equal(created.status, 201);
  const record = await db
    .collection("reservations")
    .findOne({ code: created.body.code });
  const path = `/reservations/${record._id}/note`;
  const empty = await admin.get("/api/admin" + path);
  assert.deepEqual(empty.body, {
    text: "",
    revision: 0,
    updatedAt: null,
    updatedBy: null,
  });

  const first = await adminPut(path, {
    text: "Prefiere la cancha techada si llueve.",
    expectedRevision: 0,
  });
  assert.equal(first.status, 200);
  assert.equal(first.body.revision, 1);
  assert.equal(first.body.updatedBy.email, "test@example.invalid");

  const concurrent = await Promise.all([
    adminPut(path, { text: "Trae paletas del club.", expectedRevision: 1 }),
    adminPut(path, { text: "Llega diez minutos antes.", expectedRevision: 1 }),
  ]);
  assert.deepEqual(
    concurrent.map((response) => response.status).sort(),
    [200, 409],
  );
  const rejected = concurrent.find((response) => response.status === 409);
  assert.equal(rejected.body.details.current.revision, 2);
  const stored = await admin.get("/api/admin" + path);
  assert.equal(stored.body.revision, 2);
  assert.equal(stored.body.text, rejected.body.details.current.text);
  assert.equal(
    (await adminPut(path, { text: "x".repeat(1001), expectedRevision: 2 }))
      .status,
    400,
  );
  assert.equal(
    (await admin.get("/api/admin" + path)).body.text,
    stored.body.text,
  );

  const history = await admin.get(
    `/api/admin/reservations/${record._id}/history`,
  );
  assert.equal(
    history.body.filter((item) => item.action === "internal_note_updated")
      .length,
    2,
  );
  assert.ok(
    history.body
      .filter((item) => item.action === "internal_note_updated")
      .every((item) => item.actor.email === "test@example.invalid"),
  );

  const privateLookup = await request(app)
    .post("/api/reservations/lookup")
    .set("Origin", origin)
    .send({ token: created.body.token });
  for (const field of ["internalNote", "note", "noteRevision", "updatedBy"])
    assert.equal(privateLookup.body[field], undefined);
  const publicAvailability = await request(app).get(
    `/api/availability?from=${noteDate}&days=1`,
  );
  assert.equal(publicAvailability.body.reservations, undefined);
  const adminList = await admin.get(
    `/api/admin/reservations?search=${created.body.code}`,
  );
  assert.equal(adminList.body.items[0].internalNote, undefined);
  assert.equal(adminList.body.items[0].noteRevision, undefined);
});
test("bloqueos parciales impiden reservar, detectan conflictos y pueden liberarse", async () => {
  const block = await adminPost("/blocks", {
    date,
    courtId: 1,
    start: 760,
    duration: 30,
    reason: "Mantenimiento",
  });
  assert.equal(block.status, 201);
  assert.equal((await book(payload({ start: 750 }))).status, 409);
  assert.equal(
    (
      await adminPost("/blocks", {
        date,
        courtId: 1,
        start: 500,
        duration: 30,
        reason: "Torneo",
      })
    ).status,
    409,
  );
  assert.equal(
    (await adminPost(`/blocks/${block.body._id}/unblock`, {})).status,
    200,
  );
  assert.equal((await book(payload({ start: 750 }))).status, 201);
});
test("bloqueo y desbloqueo múltiple son atómicos, reintentables y conservan fragmentos", async () => {
  const batchDate = "2030-06-19";
  const selections = [
    { courtId: 1, start: 480, duration: 90 },
    { courtId: 1, start: 570, duration: 90 },
    { courtId: 1, start: 750, duration: 90 },
    { courtId: 2, start: 480, duration: 90 },
  ];
  const blockKey = randomUUID();
  const blocked = await adminBatch(
    "",
    { date: batchDate, selections },
    blockKey,
  );
  assert.equal(blocked.status, 201);
  assert.equal(blocked.body.affected, 4);
  assert.equal(
    await db
      .collection("blocks")
      .countDocuments({ date: batchDate, active: true }),
    3,
  );
  assert.equal(
    (await adminBatch("", { date: batchDate, selections }, blockKey)).status,
    201,
  );
  assert.equal(
    await db
      .collection("blocks")
      .countDocuments({ date: batchDate, active: true }),
    3,
  );

  assert.equal(
    (await book(payload({ date: batchDate, courtId: 2, start: 570 }))).status,
    201,
  );
  const atomicConflict = await adminBatch("", {
    date: batchDate,
    selections: [
      { courtId: 1, start: 660, duration: 90 },
      { courtId: 2, start: 570, duration: 90 },
    ],
  });
  assert.equal(atomicConflict.status, 409);
  assert.equal(
    await db.collection("blocks").countDocuments({
      date: batchDate,
      courtId: 1,
      active: true,
      start: { $lt: 750 },
      end: { $gt: 660 },
    }),
    0,
  );

  const concurrent = await Promise.all([
    adminBatch("", {
      date: batchDate,
      selections: [{ courtId: 2, start: 660, duration: 90 }],
    }),
    adminBatch("", {
      date: batchDate,
      selections: [{ courtId: 2, start: 660, duration: 90 }],
    }),
  ]);
  assert.deepEqual(
    concurrent.map((response) => response.status).sort(),
    [201, 409],
  );

  const partialKey = randomUUID();
  const partial = await adminBatch(
    "/unblock",
    {
      date: batchDate,
      selections: [{ courtId: 1, start: 570, duration: 90 }],
    },
    partialKey,
  );
  assert.equal(partial.status, 200);
  const afterPartial = await request(app).get(
    `/api/availability?from=${batchDate}&days=1`,
  );
  const courtOne = afterPartial.body.days[0].courts[0].slots;
  assert.equal(courtOne.find((slot) => slot.start === 480).status, "blocked");
  assert.equal(courtOne.find((slot) => slot.start === 570).status, "free");
  assert.equal(courtOne.find((slot) => slot.start === 750).status, "blocked");
  assert.equal(
    (
      await adminBatch(
        "/unblock",
        {
          date: batchDate,
          selections: [{ courtId: 1, start: 570, duration: 90 }],
        },
        partialKey,
      )
    ).status,
    200,
  );

  const released = await adminBatch("/unblock", {
    date: batchDate,
    selections: [
      { courtId: 1, start: 480, duration: 90 },
      { courtId: 2, start: 480, duration: 90 },
    ],
  });
  assert.equal(released.status, 200);
  const finalAvailability = await request(app).get(
    `/api/availability?from=${batchDate}&days=1`,
  );
  assert.equal(
    finalAvailability.body.days[0].courts[0].slots.find(
      (slot) => slot.start === 480,
    ).status,
    "free",
  );
  assert.equal(
    finalAvailability.body.days[0].courts[1].slots.find(
      (slot) => slot.start === 480,
    ).status,
    "free",
  );
  const operations = await db
    .collection("audit")
    .find({ action: { $in: ["blocked_multiple", "unblocked_multiple"] } })
    .toArray();
  assert.ok(operations.length >= 3);
  assert.ok(
    operations.every(
      (operation) =>
        operation.actor.email === "test@example.invalid" &&
        operation.details.selections.length > 0,
    ),
  );
});
test("turnos fijos: vista previa, conflictos, atomicidad, reintentos y cancelaciones", async () => {
  const recurring = {
    name: "Cliente fijo",
    phone: "2966555123",
    courtId: 1,
    weekday: 1,
    start: 930,
    startDate: "2030-08-01",
    endDate: "2030-08-31",
  };
  assert.equal(
    (await book(payload({ date: "2030-08-05", start: 930 }))).status,
    201,
  );
  const preview = await adminRecurring("/preview", recurring);
  assert.equal(preview.status, 200);
  assert.deepEqual(
    preview.body.occurrences.map((item) => item.date),
    ["2030-08-05", "2030-08-12", "2030-08-19", "2030-08-26"],
  );
  assert.equal(preview.body.occurrences[0].conflict.type, "reservation");
  assert.ok(
    preview.body.occurrences.slice(1).every((item) => item.total === 32000),
  );

  const before = await db
    .collection("reservations")
    .countDocuments({ recurring: true });
  const unresolved = await adminRecurring("", {
    ...recurring,
    excludedDates: [],
  });
  assert.equal(unresolved.status, 409);
  assert.equal(
    await db.collection("reservations").countDocuments({ recurring: true }),
    before,
  );

  const createKey = randomUUID();
  const accepted = { ...recurring, excludedDates: ["2030-08-05"] };
  const created = await adminRecurring("", accepted, createKey);
  assert.equal(created.status, 201);
  assert.equal(created.body.created, 3);
  const retried = await adminRecurring("", accepted, createKey);
  assert.equal(retried.status, 201);
  assert.deepEqual(retried.body, created.body);
  assert.equal(
    await db.collection("reservations").countDocuments({
      seriesId: new ObjectId(created.body.seriesId),
    }),
    3,
  );
  const occurrenceToMove = await db.collection("reservations").findOne({
    seriesId: new ObjectId(created.body.seriesId),
  });
  const originalOccurrenceDate = occurrenceToMove.seriesOccurrenceDate;
  assert.equal(
    (
      await adminReschedule(occurrenceToMove._id, {
        date: occurrenceToMove.date,
        courtId: 2,
        start: 1110,
        duration: 90,
        expectedRevision: 0,
      })
    ).status,
    200,
  );
  const movedOccurrence = await db
    .collection("reservations")
    .findOne({ _id: occurrenceToMove._id });
  assert.equal(movedOccurrence.seriesOccurrenceDate, originalOccurrenceDate);
  assert.equal(movedOccurrence.courtId, 2);
  assert.equal(
    await db.collection("reservations").countDocuments({
      seriesId: new ObjectId(created.body.seriesId),
      courtId: 1,
    }),
    2,
  );

  const concurrentPayload = {
    ...recurring,
    courtId: 2,
    start: 1020,
    startDate: "2030-09-01",
    endDate: "2030-09-30",
    excludedDates: [],
  };
  const concurrent = await Promise.all([
    adminRecurring("", concurrentPayload),
    adminRecurring("", concurrentPayload),
  ]);
  assert.deepEqual(
    concurrent.map((response) => response.status).sort(),
    [201, 409],
  );
  const concurrentSeries = concurrent.find(
    (response) => response.status === 201,
  ).body;
  const seriesId = new ObjectId(concurrentSeries.seriesId);
  const occurrences = await db
    .collection("reservations")
    .find({ seriesId })
    .sort({ seriesOccurrenceDate: 1 })
    .toArray();
  assert.ok(occurrences.length >= 4);
  assert.ok(
    occurrences.every(
      (item, index) =>
        index === 0 ||
        (new Date(item.seriesOccurrenceDate) -
          new Date(occurrences[index - 1].seriesOccurrenceDate)) /
          86400000 ===
          7,
    ),
  );

  const firstPreview = await admin.get(
    `/api/admin/recurring-series/${seriesId}/cancellation-preview?fromDate=${occurrences[0].seriesOccurrenceDate}&scope=one`,
  );
  assert.equal(firstPreview.body.items.length, 1);
  assert.equal(
    (
      await adminRecurring(`/${seriesId}/cancel`, {
        fromDate: occurrences[0].seriesOccurrenceDate,
        scope: "one",
        expectedRevision: firstPreview.body.revision,
        reason: "Ausencia avisada",
      })
    ).status,
    200,
  );
  assert.equal(
    (await db.collection("reservations").findOne({ _id: occurrences[0]._id }))
      .active,
    false,
  );
  assert.equal(
    (await db.collection("reservations").findOne({ _id: occurrences[1]._id }))
      .active,
    true,
  );

  const futurePreview = await admin.get(
    `/api/admin/recurring-series/${seriesId}/cancellation-preview?fromDate=${occurrences[1].seriesOccurrenceDate}&scope=following`,
  );
  const cancelKey = randomUUID();
  const futureBody = {
    fromDate: occurrences[1].seriesOccurrenceDate,
    scope: "following",
    expectedRevision: futurePreview.body.revision,
    reason: "Fin del turno fijo",
  };
  const cancelled = await adminRecurring(
    `/${seriesId}/cancel`,
    futureBody,
    cancelKey,
  );
  assert.equal(cancelled.status, 200);
  assert.equal(cancelled.body.cancelled, occurrences.length - 1);
  assert.deepEqual(
    (await adminRecurring(`/${seriesId}/cancel`, futureBody, cancelKey)).body,
    cancelled.body,
  );
  assert.equal(
    await db
      .collection("reservations")
      .countDocuments({ seriesId, active: true }),
    0,
  );
  assert.ok(
    await db.collection("audit").findOne({
      entityId: seriesId,
      action: "recurring_series_cancelled",
      "actor.email": "test@example.invalid",
    }),
  );
});

test("pagos presenciales: parciales, completos, concurrencia, reintentos, anulaciones y privacidad", async () => {
  const created = await book(
    payload({ date: "2030-10-01", courtId: 1, start: 480 }),
  );
  assert.equal(created.status, 201);
  const reservation = await db
    .collection("reservations")
    .findOne({ code: created.body.code });
  const initial = await admin.get(
    `/api/admin/reservations/${reservation._id}/payments`,
  );
  assert.deepEqual(initial.body.summary, {
    currency: "ARS",
    totalMinor: 3200000,
    paidMinor: 0,
    balanceMinor: 3200000,
    excessMinor: 0,
    status: "pending",
    revision: 0,
  });

  const partialBody = {
    amountMinor: 1000000,
    method: "cash",
    expectedRevision: 0,
  };
  const partialKey = randomUUID();
  const partial = await adminPayment(
    reservation._id,
    "",
    partialBody,
    partialKey,
  );
  assert.equal(partial.status, 201);
  assert.equal(partial.body.summary.status, "partial");
  assert.equal(partial.body.summary.paidMinor, 1000000);
  assert.equal(partial.body.summary.balanceMinor, 2200000);
  assert.deepEqual(
    (await adminPayment(reservation._id, "", partialBody, partialKey)).body,
    partial.body,
  );
  assert.equal(
    await db.collection("payments").countDocuments({
      reservationId: reservation._id,
      status: "confirmed",
    }),
    1,
  );

  const fullAttempts = await Promise.all([
    adminPayment(reservation._id, "", {
      amountMinor: 2200000,
      method: "bank_transfer",
      expectedRevision: 1,
    }),
    adminPayment(reservation._id, "", {
      amountMinor: 2200000,
      method: "bank_transfer",
      expectedRevision: 1,
    }),
  ]);
  assert.deepEqual(
    fullAttempts.map((response) => response.status).sort(),
    [201, 409],
  );
  const completed = fullAttempts.find((response) => response.status === 201);
  assert.equal(completed.body.summary.status, "paid");
  assert.equal(completed.body.summary.balanceMinor, 0);
  assert.equal(
    (
      await adminPayment(reservation._id, "", {
        amountMinor: 1,
        method: "cash",
        expectedRevision: 2,
      })
    ).status,
    409,
  );

  const transfer = completed.body.movements.find(
    (movement) => movement.method === "bank_transfer",
  );
  const voidBody = {
    reason: "Importe cargado por error",
    expectedRevision: 2,
    expectedMovementRevision: 0,
  };
  const voidKey = randomUUID();
  const voided = await adminPayment(
    reservation._id,
    `/${transfer.id}/void`,
    voidBody,
    voidKey,
  );
  assert.equal(voided.status, 200);
  assert.equal(voided.body.summary.status, "partial");
  assert.equal(voided.body.summary.paidMinor, 1000000);
  assert.equal(
    voided.body.movements.find((movement) => movement.id === transfer.id)
      .status,
    "voided",
  );
  assert.deepEqual(
    (
      await adminPayment(
        reservation._id,
        `/${transfer.id}/void`,
        voidBody,
        voidKey,
      )
    ).body,
    voided.body,
  );
  assert.equal(
    (
      await adminPayment(reservation._id, `/${transfer.id}/void`, {
        ...voidBody,
        expectedRevision: 3,
      })
    ).status,
    409,
  );

  const privateResult = await request(app)
    .post("/api/reservations/lookup")
    .set("Origin", origin)
    .send({ token: created.body.token });
  assert.equal(privateResult.body.paymentStatus, "partial");
  assert.equal(privateResult.body.paidMinor, 1000000);
  assert.equal(privateResult.body.balanceMinor, 2200000);
  assert.equal(privateResult.body.movements, undefined);
  assert.equal(privateResult.body.createdBy, undefined);
  assert.equal(privateResult.body.externalReference, undefined);

  const cancelled = await adminPost(`/reservations/${reservation._id}/cancel`, {
    reason: "Prueba de cancelación",
  });
  assert.equal(cancelled.status, 200);
  const afterCancellation = await admin.get(
    `/api/admin/reservations/${reservation._id}/payments`,
  );
  assert.equal(afterCancellation.body.summary.paidMinor, 1000000);
  assert.equal(afterCancellation.body.movements.length, 2);

  const lowerPrice = await book(
    payload({ date: "2030-10-02", courtId: 2, start: 480 }),
  );
  const lowerReservation = await db
    .collection("reservations")
    .findOne({ code: lowerPrice.body.code });
  assert.equal(
    (
      await adminPayment(lowerReservation._id, "", {
        amountMinor: 3600000,
        method: "cash",
        expectedRevision: 0,
      })
    ).status,
    201,
  );
  assert.equal(
    (
      await adminReschedule(lowerReservation._id, {
        date: "2030-10-02",
        courtId: 1,
        start: 1200,
        duration: 90,
        expectedRevision: 0,
      })
    ).status,
    200,
  );
  const excess = await admin.get(
    `/api/admin/reservations/${lowerReservation._id}/payments`,
  );
  assert.equal(excess.body.summary.paidMinor, 3600000);
  assert.equal(excess.body.summary.totalMinor, 3200000);
  assert.equal(excess.body.summary.balanceMinor, 0);
  assert.equal(excess.body.summary.excessMinor, 400000);
  assert.equal(excess.body.summary.status, "paid");

  const paidFilter = await admin.get(
    "/api/admin/reservations?paymentStatus=paid&pageSize=50",
  );
  assert.ok(
    paidFilter.body.items.some(
      (item) => item._id === String(lowerReservation._id),
    ),
  );
  assert.ok(
    paidFilter.body.items.every((item) => item.paymentStatus === "paid"),
  );

  const legacy = await db.collection("reservations").findOne({});
  await db.collection("reservations").updateOne(
    { _id: legacy._id },
    {
      $unset: {
        totalMinor: "",
        paidMinor: "",
        paymentStatus: "",
        paymentRevision: "",
      },
    },
  );
  const legacyPayments = await admin.get(
    `/api/admin/reservations/${legacy._id}/payments`,
  );
  assert.equal(legacyPayments.body.summary.status, "pending");
  assert.equal(legacyPayments.body.summary.paidMinor, 0);

  const recurringOccurrence = await db
    .collection("reservations")
    .findOne({ recurring: true, active: true });
  const otherOccurrence = await db.collection("reservations").findOne({
    seriesId: recurringOccurrence.seriesId,
    _id: { $ne: recurringOccurrence._id },
    active: true,
  });
  assert.ok(otherOccurrence);
  assert.equal(
    (
      await adminPayment(recurringOccurrence._id, "", {
        amountMinor: 500000,
        method: "cash",
        expectedRevision: 0,
      })
    ).status,
    201,
  );
  assert.equal(
    (await admin.get(`/api/admin/reservations/${otherOccurrence._id}/payments`))
      .body.summary.paidMinor,
    0,
  );

  const paymentList = await admin.get(
    `/api/admin/payments?search=${created.body.code}&from=2030-06-14&to=2030-06-14&method=cash&page=1&pageSize=1`,
  );
  assert.equal(paymentList.status, 200);
  assert.equal(paymentList.body.pageSize, 1);
  assert.ok(paymentList.body.total >= 1);
  assert.equal(paymentList.body.items[0].reservation.code, created.body.code);
  assert.equal(paymentList.body.items[0].method, "cash");
  assert.equal(paymentList.body.items[0].reservation.tokenHash, undefined);
  assert.equal(paymentList.body.items[0].externalReference, undefined);
  const voidedList = await admin.get(
    `/api/admin/payments?search=${created.body.code}&status=voided`,
  );
  assert.equal(voidedList.body.total, 1);
  assert.equal(
    voidedList.body.items[0].voidReason,
    "Importe cargado por error",
  );

  const generalHistory = await admin.get("/api/admin/history?date=2030-10-01");
  const paymentEvents = generalHistory.body.filter((item) =>
    ["payment_recorded", "payment_voided"].includes(item.action),
  );
  assert.equal(
    paymentEvents.filter((item) => item.action === "payment_recorded").length,
    2,
  );
  assert.equal(
    paymentEvents.filter((item) => item.action === "payment_voided").length,
    1,
  );
  assert.ok(
    paymentEvents.every(
      (item) =>
        item.actor.email === "test@example.invalid" &&
        Number.isSafeInteger(item.details.amountMinor) &&
        item.details.method,
    ),
  );
});

test("asistencia administrativa respeta horarios, correcciones, concurrencia y privacidad", async () => {
  const created = await book(
    payload({ date: "2030-11-01", courtId: 1, start: 480 }),
  );
  assert.equal(created.status, 201);
  const reservation = await db
    .collection("reservations")
    .findOne({ code: created.body.code });
  assert.equal(reservation.attendanceStatus, "unregistered");
  assert.equal(
    (
      await adminAttendance(reservation._id, {
        status: "attended",
        reason: "",
        expectedRevision: 0,
        expectedReservationRevision: 0,
      })
    ).status,
    409,
  );
  const payment = await adminPayment(reservation._id, "", {
    amountMinor: 400000,
    method: "cash",
    expectedRevision: 0,
  });
  assert.equal(payment.status, 201);
  await db
    .collection("reservations")
    .updateOne(
      { _id: reservation._id },
      { $set: { date: "2030-06-14", start: 540, end: 630 } },
    );
  const atStart = {
    status: "attended",
    reason: "",
    expectedRevision: 0,
    expectedReservationRevision: 0,
  };
  assert.equal(
    (await adminAttendance(reservation._id, { ...atStart, status: "absent" }))
      .status,
    409,
  );
  const attendanceKey = randomUUID();
  const attended = await adminAttendance(
    reservation._id,
    atStart,
    attendanceKey,
  );
  assert.equal(attended.status, 200);
  assert.equal(attended.body.status, "attended");
  assert.deepEqual(
    (await adminAttendance(reservation._id, atStart, attendanceKey)).body,
    attended.body,
  );
  assert.equal(
    await db.collection("audit").countDocuments({
      entityId: reservation._id,
      action: "attendance_updated",
    }),
    1,
  );
  assert.equal(
    (
      await adminAttendance(reservation._id, {
        status: "unregistered",
        reason: "",
        expectedRevision: 1,
        expectedReservationRevision: 0,
      })
    ).status,
    400,
  );
  const corrected = await adminAttendance(reservation._id, {
    status: "unregistered",
    reason: "Marcación cargada por error",
    expectedRevision: 1,
    expectedReservationRevision: 0,
  });
  assert.equal(corrected.status, 200);
  assert.equal(corrected.body.status, "unregistered");
  const stored = await db
    .collection("reservations")
    .findOne({ _id: reservation._id });
  assert.equal(stored.paidMinor, 400000);
  assert.equal(stored.paymentStatus, "partial");
  const correctionEvent = await db.collection("audit").findOne({
    entityId: reservation._id,
    action: "attendance_updated",
    "details.correction": true,
  });
  assert.equal(correctionEvent.actor.email, "test@example.invalid");
  assert.deepEqual(
    {
      before: correctionEvent.details.before,
      after: correctionEvent.details.after,
      reason: correctionEvent.details.reason,
    },
    {
      before: "attended",
      after: "unregistered",
      reason: "Marcación cargada por error",
    },
  );
  const privateResult = await request(app)
    .post("/api/reservations/lookup")
    .set("Origin", origin)
    .send({ token: created.body.token });
  assert.equal(privateResult.body.attendanceStatus, undefined);
  assert.equal(privateResult.body.attendanceRevision, undefined);
  await db
    .collection("reservations")
    .updateOne(
      { _id: reservation._id },
      { $set: { date: "2030-11-01", start: 480, end: 570 } },
    );

  const endedCreated = await book(
    payload({ date: "2030-11-02", courtId: 1, start: 480 }),
  );
  const ended = await db
    .collection("reservations")
    .findOne({ code: endedCreated.body.code });
  await db
    .collection("reservations")
    .updateOne(
      { _id: ended._id },
      { $set: { date: "2030-06-14", start: 450, end: 540 } },
    );
  assert.equal(
    (
      await adminAttendance(ended._id, {
        status: "absent",
        reason: "",
        expectedRevision: 0,
        expectedReservationRevision: 0,
      })
    ).status,
    200,
  );
  await db
    .collection("reservations")
    .updateOne(
      { _id: ended._id },
      { $set: { date: "2030-11-02", start: 480, end: 570 } },
    );

  const concurrentCreated = await book(
    payload({ date: "2030-11-03", courtId: 1, start: 480 }),
  );
  const concurrent = await db
    .collection("reservations")
    .findOne({ code: concurrentCreated.body.code });
  await db
    .collection("reservations")
    .updateOne(
      { _id: concurrent._id },
      { $set: { date: "2030-06-14", start: 450, end: 540 } },
    );
  const concurrentBody = {
    reason: "",
    expectedRevision: 0,
    expectedReservationRevision: 0,
  };
  const concurrentResults = await Promise.all([
    adminAttendance(concurrent._id, {
      ...concurrentBody,
      status: "attended",
    }),
    adminAttendance(concurrent._id, {
      ...concurrentBody,
      status: "absent",
    }),
  ]);
  assert.deepEqual(
    concurrentResults.map((response) => response.status).sort(),
    [200, 409],
  );
  assert.equal(
    await db.collection("audit").countDocuments({
      entityId: concurrent._id,
      action: "attendance_updated",
    }),
    1,
  );
  await db
    .collection("reservations")
    .updateOne(
      { _id: concurrent._id },
      { $set: { date: "2030-11-03", start: 480, end: 570 } },
    );

  const cancelledCreated = await book(
    payload({ date: "2030-11-04", courtId: 1, start: 480 }),
  );
  const cancelled = await db
    .collection("reservations")
    .findOne({ code: cancelledCreated.body.code });
  assert.equal(
    (
      await adminPost(`/reservations/${cancelled._id}/cancel`, {
        reason: "Prueba",
      })
    ).status,
    200,
  );
  assert.equal(
    (
      await adminAttendance(cancelled._id, {
        status: "attended",
        reason: "",
        expectedRevision: 0,
        expectedReservationRevision: 1,
      })
    ).status,
    409,
  );

  const activeRecurring = await db.collection("reservations").findOne({
    recurring: true,
    active: true,
  });
  const otherOccurrence = await db.collection("reservations").findOne({
    seriesId: activeRecurring.seriesId,
    _id: { $ne: activeRecurring._id },
    active: true,
  });
  const originalRecurringTime = {
    date: activeRecurring.date,
    start: activeRecurring.start,
    end: activeRecurring.end,
  };
  await db
    .collection("reservations")
    .updateOne(
      { _id: activeRecurring._id },
      { $set: { date: "2030-06-14", start: 480, end: 570 } },
    );
  assert.equal(
    (
      await adminAttendance(activeRecurring._id, {
        status: "attended",
        reason: "",
        expectedRevision: 0,
        expectedReservationRevision: activeRecurring.revision || 0,
      })
    ).status,
    200,
  );
  assert.equal(
    (await db.collection("reservations").findOne({ _id: otherOccurrence._id }))
      .attendanceStatus,
    "unregistered",
  );
  await db
    .collection("reservations")
    .updateOne({ _id: activeRecurring._id }, { $set: originalRecurringTime });
  const absentFilter = await admin.get(
    "/api/admin/reservations?attendanceStatus=absent&pageSize=50",
  );
  assert.equal(absentFilter.status, 200);
  assert.ok(
    absentFilter.body.items.every((item) => item.attendanceStatus === "absent"),
  );
  const firstToday = await book(
    payload({ date: "2030-06-14", courtId: 1, start: 570 }),
  );
  const secondToday = await book(
    payload({ date: "2030-06-14", courtId: 2, start: 660 }),
  );
  const cancelledToday = await book(
    payload({ date: "2030-06-14", courtId: 2, start: 570 }),
  );
  const cancelledTodayRecord = await db
    .collection("reservations")
    .findOne({ code: cancelledToday.body.code });
  await adminPost(`/reservations/${cancelledTodayRecord._id}/cancel`, {
    reason: "No debe aparecer como pendiente",
  });
  const todayList = await admin.get(
    "/api/admin/reservations?from=2030-06-14&to=2030-06-14&status=confirmed&pageSize=50",
  );
  assert.equal(todayList.status, 200);
  assert.equal(
    todayList.body.items.some((item) => item.code === cancelledToday.body.code),
    false,
  );
  assert.ok(
    todayList.body.items.findIndex(
      (item) => item.code === firstToday.body.code,
    ) <
      todayList.body.items.findIndex(
        (item) => item.code === secondToday.body.code,
      ),
  );
});

test("regeneración administrativa rota el acceso, es idempotente y conserva la reserva", async () => {
  const created = await book(
    payload({ date: "2030-11-05", courtId: 1, start: 480 }),
  );
  assert.equal(created.status, 201);
  const reservation = await db
    .collection("reservations")
    .findOne({ code: created.body.code });
  assert.equal(
    (
      await adminPut(`/reservations/${reservation._id}/note`, {
        text: "Nota que debe conservarse",
        expectedRevision: 0,
      })
    ).status,
    200,
  );
  assert.equal(
    (
      await adminPayment(reservation._id, "", {
        amountMinor: 300000,
        method: "cash",
        expectedRevision: 0,
      })
    ).status,
    201,
  );
  const before = await db
    .collection("reservations")
    .findOne({ _id: reservation._id });
  const rotateKey = randomUUID();
  const rotated = await adminRotateAccess(reservation._id, 0, rotateKey);
  assert.equal(rotated.status, 200);
  assert.match(rotated.headers["cache-control"], /no-store/);
  assert.notEqual(rotated.body.token, created.body.token);
  assert.equal(rotated.body.accessRevision, 1);

  const oldLookup = await request(app)
    .post("/api/reservations/lookup")
    .set("Origin", origin)
    .send({ token: created.body.token });
  assert.equal(oldLookup.status, 404);
  assert.equal(
    oldLookup.body.error,
    "El acceso privado no es válido o fue reemplazado.",
  );
  assert.equal(
    (
      await request(app)
        .post("/api/reservations/cancel")
        .set("Origin", origin)
        .set("Idempotency-Key", randomUUID())
        .send({
          token: created.body.token,
          expectedRevision: before.revision || 0,
          reason: "",
        })
    ).status,
    404,
  );
  const newLookup = await request(app)
    .post("/api/reservations/lookup")
    .set("Origin", origin)
    .send({ token: rotated.body.token });
  assert.equal(newLookup.status, 200);
  assert.equal(newLookup.body.code, created.body.code);
  const retried = await adminRotateAccess(reservation._id, 0, rotateKey);
  assert.equal(retried.status, 200);
  assert.equal(retried.body.token, rotated.body.token);

  const after = await db
    .collection("reservations")
    .findOne({ _id: reservation._id });
  for (const field of [
    "code",
    "name",
    "phone",
    "date",
    "courtId",
    "court",
    "start",
    "end",
    "total",
    "paidMinor",
    "paymentStatus",
    "status",
    "active",
    "revision",
  ])
    assert.deepEqual(after[field], before[field], field);
  assert.deepEqual(after.internalNote, before.internalNote);
  assert.equal(
    await db.collection("payments").countDocuments({
      reservationId: reservation._id,
      status: "confirmed",
    }),
    1,
  );
  const auditEvent = await db.collection("audit").findOne({
    entityId: reservation._id,
    action: "private_access_rotated",
  });
  assert.equal(auditEvent.actor.email, "test@example.invalid");
  assert.deepEqual(auditEvent.details, { accessRevision: 1 });
  assert.equal(JSON.stringify(auditEvent).includes(rotated.body.token), false);
  const operation = await db.collection("adminOperations").findOne({
    type: "private_access_rotation",
    reservationId: reservation._id,
  });
  assert.equal(JSON.stringify(operation).includes(rotated.body.token), false);
  assert.ok(operation.resultTokenCipher);

  const rotatedAgain = await adminRotateAccess(reservation._id, 1);
  assert.equal(rotatedAgain.status, 200);
  assert.notEqual(rotatedAgain.body.token, rotated.body.token);
  const staleRetry = await adminRotateAccess(reservation._id, 0, rotateKey);
  assert.equal(staleRetry.status, 409);
  assert.equal(staleRetry.body.token, undefined);
  assert.equal(
    (
      await request(app)
        .post("/api/reservations/lookup")
        .set("Origin", origin)
        .send({ token: rotated.body.token })
    ).status,
    404,
  );
  assert.equal(
    (
      await request(app)
        .post("/api/reservations/lookup")
        .set("Origin", origin)
        .send({ token: rotatedAgain.body.token })
    ).status,
    200,
  );

  const concurrentCreated = await book(
    payload({ date: "2030-11-06", courtId: 1, start: 480 }),
  );
  const concurrent = await db
    .collection("reservations")
    .findOne({ code: concurrentCreated.body.code });
  const concurrentRotations = await Promise.all([
    adminRotateAccess(concurrent._id, 0),
    adminRotateAccess(concurrent._id, 0),
  ]);
  assert.deepEqual(
    concurrentRotations.map((response) => response.status).sort(),
    [200, 409],
  );
  const concurrentSuccess = concurrentRotations.find(
    (response) => response.status === 200,
  );
  assert.equal(
    (
      await request(app)
        .post("/api/reservations/lookup")
        .set("Origin", origin)
        .send({ token: concurrentSuccess.body.token })
    ).status,
    200,
  );

  const recurringOccurrence = await db.collection("reservations").findOne({
    recurring: true,
    active: true,
  });
  const anotherOccurrence = await db.collection("reservations").findOne({
    seriesId: recurringOccurrence.seriesId,
    _id: { $ne: recurringOccurrence._id },
    active: true,
  });
  const recurringOldToken = decryptToken(
    recurringOccurrence.tokenCipher,
    tokenSecret,
  );
  const anotherToken = decryptToken(anotherOccurrence.tokenCipher, tokenSecret);
  const anotherHash = anotherOccurrence.tokenHash;
  const recurringRotation = await adminRotateAccess(
    recurringOccurrence._id,
    recurringOccurrence.accessRevision || 0,
  );
  assert.equal(recurringRotation.status, 200);
  assert.equal(
    (
      await request(app)
        .post("/api/reservations/lookup")
        .set("Origin", origin)
        .send({ token: recurringOldToken })
    ).status,
    404,
  );
  assert.equal(
    (
      await request(app)
        .post("/api/reservations/lookup")
        .set("Origin", origin)
        .send({ token: recurringRotation.body.token })
    ).body.code,
    recurringOccurrence.code,
  );
  assert.equal(
    (
      await db
        .collection("reservations")
        .findOne({ _id: anotherOccurrence._id })
    ).tokenHash,
    anotherHash,
  );
  assert.equal(
    (
      await request(app)
        .post("/api/reservations/lookup")
        .set("Origin", origin)
        .send({ token: anotherToken })
    ).status,
    200,
  );
});

test("endpoints administrativos requieren sesión y CSRF; logout invalida sesión", async () => {
  for (const path of [
    "/agenda",
    "/reservations",
    "/reservations/000000000000000000000000/history",
    "/reservations/000000000000000000000000/note",
    "/reservations/000000000000000000000000/payments",
    "/recurring-series/000000000000000000000000/cancellation-preview",
    "/payments",
    "/history",
  ])
    assert.equal((await request(app).get("/api/admin" + path)).status, 401);
  for (const path of [
    "/reservations",
    "/blocks",
    "/blocks/batch",
    "/blocks/batch/unblock",
    "/reservations/000000000000000000000000/cancel",
    "/reservations/000000000000000000000000/reschedule",
    "/recurring-series/preview",
    "/recurring-series",
    "/recurring-series/000000000000000000000000/cancel",
    "/reservations/000000000000000000000000/payments",
    "/reservations/000000000000000000000000/payments/000000000000000000000000/void",
    "/reservations/000000000000000000000000/attendance",
    "/reservations/000000000000000000000000/private-access",
    "/blocks/000000000000000000000000/unblock",
  ])
    assert.equal(
      (
        await request(app)
          .post("/api/admin" + path)
          .set("Origin", origin)
          .send({})
      ).status,
      401,
    );
  assert.equal(
    (
      await request(app)
        .put("/api/admin/configuration")
        .set("Origin", origin)
        .send({})
    ).status,
    401,
  );
  assert.equal(
    (
      await request(app)
        .put("/api/admin/reservations/000000000000000000000000/note")
        .set("Origin", origin)
        .send({ text: "x", expectedRevision: 0 })
    ).status,
    401,
  );
  assert.equal(
    (await admin.post("/api/admin/blocks").set("Origin", origin).send({}))
      .status,
    403,
  );
  assert.equal(
    (await adminPost("/blocks", { courtId: { $ne: null }, reason: "x" }))
      .status,
    400,
  );
});
test("cancelación privada respeta política, plazo, reintentos, concurrencia, pagos y turnos fijos", async () => {
  const setPolicy = async (enabled, minHours) => {
    const agenda = (await admin.get("/api/admin/agenda?date=2030-07-14")).body;
    return adminPut("/configuration", {
      version: agenda.version,
      courts: agenda.courts,
      playerCancellation: { configured: true, enabled, minHours },
    });
  };
  const playerCancel = (token, expectedRevision, key, reason = "") =>
    request(app)
      .post("/api/reservations/cancel")
      .set("Origin", origin)
      .set("Idempotency-Key", key)
      .send({ token, expectedRevision, reason });

  const exact = await book(
    payload({ date: "2030-07-14", courtId: 1, start: 480 }),
  );
  assert.equal(exact.status, 201);
  assert.equal(exact.body.cancellation.enabled, false);
  assert.equal(
    (await playerCancel(exact.body.token, 0, randomUUID())).status,
    409,
  );

  const exactRecord = await db
    .collection("reservations")
    .findOne({ code: exact.body.code });
  const paid = await adminPayment(exactRecord._id, "", {
    amountMinor: 500000,
    method: "cash",
    expectedRevision: 0,
  });
  assert.equal(paid.status, 201, JSON.stringify(paid.body));
  assert.equal((await setPolicy(true, 720)).status, 200);
  const outside = await playerCancel(
    exact.body.token,
    0,
    randomUUID(),
    "Fuera del plazo",
  );
  assert.equal(outside.status, 409);
  assert.match(outside.body.error, /720 horas/);

  assert.equal((await setPolicy(true, 719)).status, 200);
  const cancelKey = randomUUID();
  const cancelled = await playerCancel(
    exact.body.token,
    0,
    cancelKey,
    "Cambio de planes",
  );
  assert.equal(cancelled.status, 200);
  assert.equal(cancelled.body.status, "cancelled");
  assert.equal(cancelled.body.paidMinor, 500000);
  const retry = await playerCancel(
    exact.body.token,
    0,
    cancelKey,
    "Cambio de planes",
  );
  assert.equal(retry.status, 200);
  assert.equal(retry.body.code, exact.body.code);
  assert.equal((await setPolicy(true, 0)).status, 200);
  assert.equal(
    await db.collection("payments").countDocuments({
      reservationId: exactRecord._id,
      status: "confirmed",
    }),
    1,
  );
  assert.ok(
    await db.collection("audit").findOne({
      entityId: exactRecord._id,
      action: "cancelled_by_player",
      "actor.type": "player",
    }),
  );
  assert.equal(
    (
      await request(app)
        .post("/api/reservations/lookup")
        .set("Origin", origin)
        .send({ token: exact.body.token })
    ).body.status,
    "cancelled",
  );
  const released = await request(app).get(
    "/api/availability?from=2030-07-14&days=1",
  );
  assert.equal(released.body.days[0].courts[0].slots[0].status, "free");

  const inside = await book(
    payload({ date: "2030-07-15", courtId: 1, start: 480 }),
  );
  assert.equal(
    (await playerCancel(inside.body.token, 0, randomUUID())).status,
    200,
  );
  const started = await book(
    payload({ date: "2030-07-18", courtId: 1, start: 480 }),
  );
  const startedRecord = await db
    .collection("reservations")
    .findOne({ code: started.body.code });
  await db
    .collection("reservations")
    .updateOne(
      { _id: startedRecord._id },
      { $set: { date: "2030-06-14", start: 480, end: 570 } },
    );
  assert.equal(
    (await playerCancel(started.body.token, 0, randomUUID())).status,
    409,
  );
  assert.equal(
    (await db.collection("reservations").findOne({ _id: startedRecord._id }))
      .active,
    true,
  );
  assert.equal(
    (await playerCancel("not-a-private-token", 0, randomUUID())).status,
    404,
  );

  const concurrent = await book(
    payload({ date: "2030-07-20", courtId: 1, start: 480 }),
  );
  const concurrentRecord = await db
    .collection("reservations")
    .findOne({ code: concurrent.body.code });
  assert.equal(
    (
      await adminReschedule(concurrentRecord._id, {
        date: "2030-07-20",
        courtId: 2,
        start: 480,
        duration: 90,
        expectedRevision: 0,
      })
    ).status,
    200,
  );
  const staleCancellation = await playerCancel(
    concurrent.body.token,
    0,
    randomUUID(),
  );
  assert.equal(staleCancellation.status, 409);
  const preserved = await db
    .collection("reservations")
    .findOne({ _id: concurrentRecord._id });
  assert.equal(preserved.active, true);
  assert.equal(preserved.courtId, 2);

  const recurring = await adminRecurring("", {
    name: "Jugador recurrente",
    phone: "2966777888",
    courtId: 2,
    weekday: 1,
    start: 750,
    startDate: "2030-07-01",
    endDate: "2030-07-15",
    excludedDates: [],
  });
  assert.equal(recurring.status, 201);
  const seriesId = new ObjectId(recurring.body.seriesId);
  const occurrences = await db
    .collection("reservations")
    .find({ seriesId })
    .sort({ seriesOccurrenceDate: 1 })
    .toArray();
  assert.ok(occurrences.length > 1);
  const occurrenceToken = decryptToken(occurrences[0].tokenCipher, tokenSecret);
  assert.equal(
    (
      await playerCancel(
        occurrenceToken,
        occurrences[0].revision || 0,
        randomUUID(),
      )
    ).status,
    200,
  );
  assert.equal(
    await db.collection("reservations").countDocuments({
      seriesId,
      active: true,
    }),
    occurrences.length - 1,
  );
});

test("la disponibilidad y creación pública respetan la anticipación configurada", async () => {
  const current = (await admin.get("/api/admin/agenda?date=2030-06-14")).body;
  assert.equal(
    (
      await adminPut("/configuration", {
        version: current.version,
        courts: current.courts,
        playerCancellation: current.playerCancellation,
        bookingAdvanceDays: 14,
      })
    ).status,
    200,
  );
  try {
    const boundary = await request(app).get(
      "/api/availability?from=2030-06-28&days=1",
    );
    assert.equal(boundary.status, 200);
    assert.equal(boundary.body.bookingAdvanceDays, 14);
    assert.equal(boundary.body.lastBookableDate, "2030-06-28");
    assert.equal(
      (await request(app).get("/api/availability?from=2030-06-29&days=1"))
        .status,
      400,
    );
    assert.equal(
      (await book(payload({ date: "2030-06-28", courtId: 2, start: 480 })))
        .status,
      201,
    );
    assert.equal(
      (await book(payload({ date: "2030-06-29", courtId: 2, start: 480 })))
        .status,
      400,
    );
    assert.equal(
      (await admin.get("/api/admin/agenda?date=2030-06-29")).status,
      200,
    );
  } finally {
    const latest = (await admin.get("/api/admin/agenda?date=2030-06-14")).body;
    const restored = await adminPut("/configuration", {
      version: latest.version,
      courts: latest.courts,
      playerCancellation: latest.playerCancellation,
      bookingAdvanceDays: 365,
    });
    assert.equal(restored.status, 200);
  }
});

test("reglas de fecha, horario, precio y configuración con conflictos", async () => {
  assert.deepEqual(clubNow(new Date("2030-06-15T01:30:00Z")), {
    date: "2030-06-14",
    minute: 1350,
  });
  for (const change of [
    { date: "2030-06-13" },
    { date: "2030-02-30" },
    { start: 0 },
    { start: 481 },
    { duration: 30 },
    { phone: "invalid" },
    { date: "2030-06-14", start: 480 },
  ])
    assert.equal((await book(payload(change))).status, 400);
  const current = (await admin.get("/api/admin/agenda?date=" + date)).body;
  const configure = (courts) =>
    admin
      .put("/api/admin/configuration")
      .set("Origin", origin)
      .set("X-CSRF-Token", csrf)
      .send({ version: current.version, courts });
  const conflict = await configure(
    current.courts.map((c) => ({ ...c, open: 600 })),
  );
  assert.equal(conflict.status, 409);
  assert.ok(conflict.body.details.length);
  assert.equal(
    (await configure(current.courts.map((c) => ({ ...c, price: 40000 }))))
      .status,
    200,
  );
  const next = await book(payload({ start: 840, total: 1 }));
  assert.equal(next.body.total, 40000);
  assert.equal(
    (await db.collection("reservations").findOne({ date, start: 570 })).total,
    32000,
  );
  assert.equal(
    (
      await admin
        .post("/api/auth/logout")
        .set("Origin", origin)
        .set("X-CSRF-Token", csrf)
        .send({})
    ).status,
    200,
  );
  assert.equal((await admin.get("/api/admin/agenda")).status, 401);
});
