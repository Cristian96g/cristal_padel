import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { environment } from "../server/env.js";
import { getCachedRuntime } from "../server/runtime.js";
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
  });

  assert.equal(config.production, true);
  assert.equal(config.trustProxy, true);
  assert.equal(config.serveStatic, false);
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

  await assert.rejects(getCachedRuntime(cache, {}, dependencies));
  await getCachedRuntime(cache, {}, dependencies);
  assert.equal(attempts, 2);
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
});
