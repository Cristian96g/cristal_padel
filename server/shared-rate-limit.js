import { createHmac } from "node:crypto";
import { isIP } from "node:net";

export const DEFAULT_PUBLIC_RATE_LIMITS = Object.freeze({
  create: Object.freeze({
    ip: Object.freeze({ limit: 10, windowMs: 60 * 60 * 1000 }),
    phone: Object.freeze({ limit: 5, windowMs: 24 * 60 * 60 * 1000 }),
  }),
  lookup: Object.freeze({
    ip: Object.freeze({ limit: 30, windowMs: 15 * 60 * 1000 }),
    token: Object.freeze({ limit: 10, windowMs: 15 * 60 * 1000 }),
  }),
  cancel: Object.freeze({
    ip: Object.freeze({ limit: 10, windowMs: 15 * 60 * 1000 }),
    token: Object.freeze({ limit: 5, windowMs: 15 * 60 * 1000 }),
  }),
});

const transactionOptions = {
  readConcern: { level: "snapshot" },
  writeConcern: { w: "majority" },
  readPreference: "primary",
};

export function hmacIdentifier(secret, purpose, value) {
  return createHmac("sha256", Buffer.from(secret, "hex"))
    .update(`cristal-padel:${purpose}\0${value}`)
    .digest("hex");
}

export function normalizedClientIp(req) {
  const value = typeof req.ip === "string" ? req.ip.trim() : "";
  const normalized = value.startsWith("::ffff:") ? value.slice(7) : value;
  return isIP(normalized) ? normalized : "invalid";
}

export function normalizedPhoneSignal(value) {
  if (typeof value !== "string") return "invalid";
  const digits = value.replace(/\D/g, "");
  return digits.length >= 8 && digits.length <= 15 ? digits : "invalid";
}

export function createSharedRateLimiter({
  client,
  db,
  secret,
  now = () => new Date(),
}) {
  const counters = db.collection("rateLimitCounters");
  const charges = db.collection("rateLimitCharges");
  const identifier = (purpose, value) => hmacIdentifier(secret, purpose, value);

  function identities(operation, rules) {
    const current = now().getTime();
    return rules.map(({ dimension, subject, limit, windowMs }) => {
      const bucket = Math.floor(current / windowMs);
      const windowEnd = (bucket + 1) * windowMs;
      return {
        id: identifier(
          "rate-counter",
          `${operation}\0${dimension}\0${subject}\0${bucket}`,
        ),
        operation,
        dimension,
        limit,
        windowMs,
        windowEnd,
        expiresAt: new Date(windowEnd + windowMs),
      };
    });
  }

  async function consume({ operation, rules, requestKey }) {
    const entries = identities(operation, rules);
    const chargeId = requestKey
      ? identifier("rate-charge", `${operation}\0${requestKey}`)
      : null;
    const run = async () =>
      client.withSession((session) =>
        session.withTransaction(async () => {
          if (chargeId) {
            const previous = await charges.findOne(
              { _id: chargeId },
              { session },
            );
            if (
              previous &&
              (previous.allowed ||
                new Date(previous.retryAt).getTime() > now().getTime())
            )
              return {
                allowed: previous.allowed,
                retryAt: previous.retryAt,
                repeated: true,
              };
            if (previous)
              await charges.deleteOne({ _id: chargeId }, { session });
          }
          const at = now();
          const updated = [];
          for (const entry of entries) {
            updated.push(
              await counters.findOneAndUpdate(
                { _id: entry.id },
                {
                  $inc: { count: 1 },
                  $set: { lastSeenAt: at },
                  $setOnInsert: {
                    operation: entry.operation,
                    dimension: entry.dimension,
                    createdAt: at,
                    expiresAt: entry.expiresAt,
                  },
                },
                { upsert: true, returnDocument: "after", session },
              ),
            );
          }
          const exceeded = entries.filter(
            (entry, index) => (updated[index]?.count || 0) > entry.limit,
          );
          const allowed = exceeded.length === 0;
          const retryAt = allowed
            ? null
            : new Date(Math.max(...exceeded.map(({ windowEnd }) => windowEnd)));
          if (chargeId)
            await charges.insertOne(
              {
                _id: chargeId,
                operation,
                allowed,
                retryAt,
                createdAt: at,
                expiresAt: allowed
                  ? new Date(at.getTime() + 48 * 60 * 60 * 1000)
                  : new Date(retryAt.getTime() + 60 * 60 * 1000),
              },
              { session },
            );
          return { allowed, retryAt, repeated: false };
        }, transactionOptions),
      );
    try {
      return await run();
    } catch (error) {
      if (chargeId && error?.code === 11000) {
        const previous = await charges.findOne({ _id: chargeId });
        if (previous)
          return {
            allowed: previous.allowed,
            retryAt: previous.retryAt,
            repeated: true,
          };
      }
      throw error;
    }
  }

  async function assertAvailable({ operation, rules }) {
    const entries = identities(operation, rules);
    const records = await counters
      .find({ _id: { $in: entries.map(({ id }) => id) } })
      .toArray();
    const exceeded = entries.filter(
      ({ id, limit }) =>
        (records.find((record) => record._id === id)?.count || 0) >= limit,
    );
    return {
      allowed: exceeded.length === 0,
      retryAt: exceeded.length
        ? new Date(Math.max(...exceeded.map(({ windowEnd }) => windowEnd)))
        : null,
    };
  }

  return { consume, assertAvailable, identifier };
}

export function retryAfterSeconds(retryAt, now = () => new Date()) {
  return Math.max(
    1,
    Math.ceil((new Date(retryAt).getTime() - now().getTime()) / 1000),
  );
}
