import { environment } from "../server/env.js";
import { getCachedRuntime } from "../server/runtime.js";

const runtimeCacheKey = Symbol.for("cristal-padel.vercel-runtime");
const runtimeCache = (globalThis[runtimeCacheKey] ||= {});

export default async function handler(request, response) {
  try {
    const runtime = await getCachedRuntime(runtimeCache, environment());
    return runtime.app(request, response);
  } catch (error) {
    // Never include connection strings or startup error details in the response.
    console.error(
      "API startup error:",
      error?.name || "Error",
      error?.code || "",
    );
    if (!response.headersSent) {
      response.statusCode = 503;
      response.setHeader("Content-Type", "application/json; charset=utf-8");
      response.setHeader("Cache-Control", "no-store");
      response.end(
        JSON.stringify({
          error:
            "El servicio no está disponible temporalmente. Reintentá en unos minutos.",
        }),
      );
    }
  }
}
