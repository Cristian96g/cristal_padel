import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { environment } from "../server/env.js";
import { getCachedRuntime } from "../server/runtime.js";
import {
  createStartupDiagnostic,
  withStartupStage,
} from "../server/startup-diagnostics.js";
import viteConfig from "../vite.config.js";

test("Vercel activa HTTPS/proxy y admite los orígenes del sistema", () => {
  const config = environment({
    MONGODB_URI: "mongodb://example.invalid/test",
    MONGODB_DATABASE: "cristal_padel_vercel_prueba",
    SESSION_SECRET: "s".repeat(64),
    TOKEN_SECRET: "a".repeat(64),
    APP_ORIGINS: "https://cristal-padel.vercel.app",
    VERCEL: "1",
    VERCEL_ENV: "preview",
    VERCEL_URL: "cristal-padel-git-demo.vercel.app",
    VERCEL_BRANCH_URL: "cristal-padel-demo.vercel.app",
    RATE_LIMIT_CREATE_IP_MAX: "7",
    RATE_LIMIT_CREATE_IP_WINDOW_SECONDS: "120",
  });

  assert.equal(config.production, true);
  assert.equal(config.trustProxy, true);
  assert.equal(config.serveStatic, false);
  assert.equal(config.rateLimitSecret, "a".repeat(64));
  assert.deepEqual(config.publicRateLimits.create.ip, {
    limit: 7,
    windowMs: 120000,
  });
  assert.deepEqual(config.publicRateLimits.lookup.token, {
    limit: 10,
    windowMs: 900000,
  });
  assert.deepEqual(config.origins, [
    "https://cristal-padel.vercel.app",
    "https://cristal-padel-git-demo.vercel.app",
    "https://cristal-padel-demo.vercel.app",
  ]);
});

test("el runtime comparte una sola conexión entre invocaciones concurrentes", async () => {
  let connections = 0;
  let appBuilds = 0;
  const client = { close: async () => {} };
  const db = { databaseName: "test" };
  const dependencies = {
    connect: async () => {
      connections += 1;
      await Promise.resolve();
      return { client, db };
    },
    buildApp: () => {
      appBuilds += 1;
      return { app: () => {}, store: {} };
    },
  };
  const cache = {};
  const [first, second] = await Promise.all([
    getCachedRuntime(cache, {}, dependencies),
    getCachedRuntime(cache, {}, dependencies),
  ]);

  assert.strictEqual(first, second);
  assert.equal(connections, 1);
  assert.equal(appBuilds, 1);
});

test("un fallo de arranque no queda cacheado", async () => {
  let attempts = 0;
  const cache = {};
  const dependencies = {
    connect: async () => {
      attempts += 1;
      if (attempts === 1) throw new Error("temporary");
      return {
        client: { close: async () => {} },
        db: { databaseName: "test" },
      };
    },
    buildApp: () => ({ app: () => {}, store: {} }),
  };

  await assert.rejects(
    getCachedRuntime(cache, {}, dependencies),
    (error) => error.stage === "mongo_connect",
  );
  assert.equal(cache.promise, undefined);
  await getCachedRuntime(cache, {}, dependencies);
  assert.equal(attempts, 2);
});

test("el diagnóstico de MongoDB clasifica causas sin filtrar datos sensibles", () => {
  const cases = [
    {
      category: "dns",
      error: Object.assign(new Error("querySrv secret-cluster.example"), {
        code: "ECONNREFUSED",
        syscall: "querySrv",
      }),
      codes: ["ECONNREFUSED"],
    },
    {
      category: "connection",
      error: Object.assign(new Error("private host"), { code: "ETIMEDOUT" }),
      codes: ["ETIMEDOUT"],
    },
    {
      category: "tls",
      error: Object.assign(new Error("private certificate path"), {
        code: "UNABLE_TO_VERIFY_LEAF_SIGNATURE",
      }),
      codes: ["UNABLE_TO_VERIFY_LEAF_SIGNATURE"],
    },
    {
      category: "authentication",
      error: Object.assign(new Error("bad auth for private-user"), {
        code: 18,
        codeName: "AuthenticationFailed",
      }),
      codes: ["18", "AuthenticationFailed"],
    },
    {
      category: "permissions",
      error: Object.assign(new Error("not authorized on private-database"), {
        code: 13,
        codeName: "Unauthorized",
      }),
      codes: ["13", "Unauthorized"],
    },
  ];

  for (const example of cases) {
    const diagnostic = createStartupDiagnostic(
      withStartupStage("mongo_connect", example.error),
    );
    assert.deepEqual(diagnostic, {
      event: "api_startup_failure",
      stage: "mongo_connect",
      category: example.category,
      causeCodes: example.codes,
      retryable: true,
    });
    assert.doesNotMatch(
      JSON.stringify(diagnostic),
      /secret-cluster|private-user|private-database|mongodb:\/\//,
    );
  }
});

test("el diagnóstico inspecciona causas anidadas del selector de servidores", () => {
  const dnsCause = Object.assign(
    new Error("mongodb+srv://user:password@host"),
    {
      code: "ECONNREFUSED",
      syscall: "querySrv",
    },
  );
  const selectionError = Object.assign(new Error("server selection"), {
    name: "MongoServerSelectionError",
    reason: {
      servers: new Map([["private.mongodb.net", { error: dnsCause }]]),
    },
  });
  const diagnostic = createStartupDiagnostic(
    withStartupStage("mongo_connect", selectionError),
  );

  assert.equal(diagnostic.category, "dns");
  assert.deepEqual(diagnostic.causeCodes, ["ECONNREFUSED"]);
  assert.doesNotMatch(JSON.stringify(diagnostic), /user|password|mongodb\.net/);
});

test("la configuración de Vercel separa API y SPA sin tareas de datos", async () => {
  const vercel = JSON.parse(await readFile("vercel.json", "utf8"));
  const packageJson = JSON.parse(await readFile("package.json", "utf8"));

  assert.equal(vercel.installCommand, "npm ci");
  assert.equal(vercel.buildCommand, "npm run build");
  assert.equal(vercel.outputDirectory, "dist");
  assert.deepEqual(vercel.rewrites.slice(0, 2), [
    { source: "/api", destination: "/api/index" },
    { source: "/api/(.*)", destination: "/api/index" },
  ]);
  assert.deepEqual(vercel.rewrites.at(-1), {
    source: "/(.*)",
    destination: "/index.html",
  });
  assert.equal(packageJson.scripts.build, "vite build");
  assert.doesNotMatch(packageJson.scripts.build, /admin|migrat|database/i);
  assert.equal(viteConfig.base, "/");
  const globalHeaders = vercel.headers.find(
    (entry) => entry.source === "/(.*)",
  ).headers;
  const header = (name) => globalHeaders.find(({ key }) => key === name)?.value;
  assert.equal(header("Referrer-Policy"), "no-referrer");
  assert.equal(header("X-Content-Type-Options"), "nosniff");
  assert.equal(header("X-Frame-Options"), "DENY");
  assert.equal(header("Strict-Transport-Security"), "max-age=31536000");
  assert.match(
    header("Content-Security-Policy-Report-Only"),
    /default-src 'self'/,
  );
  assert.doesNotMatch(
    header("Content-Security-Policy-Report-Only"),
    /unsafe-eval|default-src \*/,
  );
});
