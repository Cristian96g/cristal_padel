import { createApp } from "./app.js";
import { connectDatabase } from "./database.js";
import { withStartupStage } from "./startup-diagnostics.js";

export async function createRuntime(
  config,
  { connect = connectDatabase, buildApp = createApp } = {},
) {
  let client;
  let db;
  try {
    ({ client, db } = await connect(config.uri, config.database));
  } catch (error) {
    throw withStartupStage("mongo_connect", error);
  }
  try {
    const { app, store } = buildApp({ client, db, ...config });
    return { app, client, db, store };
  } catch (error) {
    await client.close().catch(() => {});
    throw withStartupStage("express_create", error);
  }
}

export function getCachedRuntime(cache, config, dependencies) {
  cache.promise ||= createRuntime(config, dependencies).catch((error) => {
    // A transient cold-start failure must be retryable by the next invocation.
    delete cache.promise;
    throw error;
  });
  return cache.promise;
}
