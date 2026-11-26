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
  return {
    uri: env.MONGODB_URI,
    database: env.MONGODB_DATABASE || "cristal_padel",
    port: Number(env.PORT || 3001),
    sessionSecret: env.SESSION_SECRET,
    tokenSecret: env.TOKEN_SECRET,
    origins: [...new Set([...configuredOrigins, ...vercelOrigins])],
    production,
    trustProxy: env.TRUST_PROXY === "1" || vercel,
    serveStatic: production && !vercel,
    vercel,
  };
}
