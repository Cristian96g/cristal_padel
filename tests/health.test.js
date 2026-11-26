import test from "node:test";
import assert from "node:assert/strict";
import express from "express";
import request from "supertest";
import { healthRouter } from "../server/health.js";

function probeApp(command) {
  const app = express();
  app.use("/api/health", healthRouter({ command }));
  return app;
}

test("readiness consulta MongoDB con tiempo límite y sin crear sesión", async () => {
  const app = probeApp(async (command, options) => {
    assert.deepEqual(command, { ping: 1 });
    assert.equal(options.timeoutMS, 3000);
  });
  const response = await request(app).get("/api/health").expect(200);
  assert.deepEqual(response.body, { ok: true });
  assert.equal(response.headers["set-cookie"], undefined);
});

test("readiness devuelve 503 sin revelar errores internos", async () => {
  const app = probeApp(async () => {
    throw new Error("private database connection details");
  });
  const response = await request(app).get("/api/health").expect(503);
  assert.deepEqual(response.body, { ok: false });
});

test("liveness responde aunque MongoDB no esté disponible", async () => {
  const app = probeApp(() => assert.fail("liveness no debe consultar MongoDB"));
  const response = await request(app).get("/api/health/live").expect(200);
  assert.deepEqual(response.body, { ok: true });
});
