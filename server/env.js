import "dotenv/config";

function vercelOrigin(hostname) {
  const value = hostname?.trim();
  if (!value) return null;
  try {
    return new URL(value.includes("://") ? value : `https://${value}`).origin;
  } catch {
    return null;
  }
}

function positiveInteger(env, name, fallback) {
  const value = env[name];
  if (value == null || value.trim() === "") return fallback;
  if (!/^\d+$/.test(value) || Number(value) < 1 || Number(value) > 31_536_000)
    throw Error(`${name} debe ser un entero positivo.`);
  return Number(value);
}

function rateRule(env, prefix, defaults) {
  return {
    limit: positiveInteger(env, `${prefix}_MAX`, defaults.limit),
    windowMs:
      positiveInteger(
        env,
        `${prefix}_WINDOW_SECONDS`,
        defaults.windowMs / 1000,
      ) * 1000,
  };
}

export function environment(env = process.env) {
  if (!env.MONGODB_URI)
    throw Error(
      "Falta MONGODB_URI. Copiá .env.example a .env y configurá MongoDB.",
    );
  const vercel = env.VERCEL === "1" || Boolean(env.VERCEL_ENV);
  const configuredOrigins = (env.APP_ORIGINS || "")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);
  const vercelOrigins = [
    env.VERCEL_URL,
    env.VERCEL_BRANCH_URL,
    env.VERCEL_PROJECT_PRODUCTION_URL,
  ]
    .map(vercelOrigin)
    .filter(Boolean);
  const production = env.NODE_ENV === "production" || vercel;
  const defaultLimits = {
    create: { ip: [10, 3600], phone: [5, 86400] },
    lookup: { ip: [30, 900], token: [10, 900] },
    cancel: { ip: [10, 900], token: [5, 900] },
  };
  const publicRateLimits = Object.fromEntries(
    Object.entries(defaultLimits).map(([operation, dimensions]) => [
      operation,
      Object.fromEntries(
        Object.entries(dimensions).map(([dimension, [limit, seconds]]) => [
          dimension,
          rateRule(
            env,
            `RATE_LIMIT_${operation.toUpperCase()}_${dimension.toUpperCase()}`,
            {
              limit,
              windowMs: seconds * 1000,
            },
          ),
        ]),
      ),
    ]),
  );
  return {
    uri: env.MONGODB_URI,
    database: env.MONGODB_DATABASE || "cristal_padel",
    port: Number(env.PORT || 3001),
    sessionSecret: env.SESSION_SECRET,
    tokenSecret: env.TOKEN_SECRET,
    rateLimitSecret: env.RATE_LIMIT_SECRET || env.TOKEN_SECRET,
    publicRateLimits,
    origins: [...new Set([...configuredOrigins, ...vercelOrigins])],
    production,
    trustProxy: env.TRUST_PROXY === "1" || vercel,
    serveStatic: production && !vercel,
    vercel,
  };
}
