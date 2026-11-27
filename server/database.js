import { MongoClient } from "mongodb";
import { TIME_ZONE } from "./domain.js";
import { configureMongoDns } from "./dns.js";
import { withStartupStage } from "./startup-diagnostics.js";
import clubDetails from "../src/config/club-details.json" with { type: "json" };

const COURT_DESCRIPTION = "Cancha cerrada y techada";

export async function initializeDatabase(client, db) {
  const hello = await db.admin().command({ hello: 1 });
  if (!hello.setName && hello.msg !== "isdbgrid")
    throw new Error(
      "MongoDB requiere un replica set (también de un nodo) o Atlas para las transacciones.",
    );
  await db.collection("settings").updateOne(
    { _id: "club" },
    {
      $setOnInsert: {
        name: clubDetails.name,
        club: clubDetails,
        timeZone: TIME_ZONE,
        duration: 90,
        version: 1,
        writeRevision: 0,
        playerCancellation: {
          configured: false,
          enabled: false,
          minHours: 24,
        },
        bookingAdvanceDays: 365,
      },
    },
    { upsert: true },
  );
  await db
    .collection("settings")
    .updateOne(
      { _id: "club", bookingAdvanceDays: { $exists: false } },
      { $set: { bookingAdvanceDays: 365 } },
    );
  for (const court of [
    {
      _id: 1,
      name: "Cancha 1",
      type: COURT_DESCRIPTION,
      price: 32000,
    },
    { _id: 2, name: "Cancha 2", type: COURT_DESCRIPTION, price: 36000 },
  ]) {
    await db.collection("courts").updateOne(
      { _id: court._id },
      {
        $setOnInsert: {
          ...court,
          open: 480,
          close: 1380,
          daysOfWeek: [0, 1, 2, 3, 4, 5, 6],
        },
      },
      { upsert: true },
    );
  }
  await db
    .collection("courts")
    .updateMany(
      { _id: { $in: [1, 2] }, type: { $ne: COURT_DESCRIPTION } },
      { $set: { type: COURT_DESCRIPTION } },
    );
  await db
    .collection("reservations")
    .createIndex({ idempotencyKey: 1 }, { unique: true });
  await db
    .collection("reservations")
    .createIndex({ tokenHash: 1 }, { unique: true });
  await db
    .collection("reservations")
    .createIndex({ code: 1 }, { unique: true });
  await db
    .collection("reservations")
    .createIndex({ date: 1, courtId: 1, active: 1, start: 1 });
  await db
    .collection("reservations")
    .createIndex({ seriesId: 1, seriesOccurrenceDate: 1, active: 1 });
  await db
    .collection("recurringSeries")
    .createIndex({ status: 1, startDate: 1, endDate: 1 });
  await db
    .collection("blocks")
    .createIndex({ date: 1, courtId: 1, active: 1, start: 1 });
  await db.collection("admins").createIndex({ email: 1 }, { unique: true });
  await db
    .collection("rateLimitCounters")
    .createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 });
  await db
    .collection("rateLimitCharges")
    .createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 });
  await db.collection("audit").createIndex({ entityId: 1, at: 1 });
  await db
    .collection("payments")
    .createIndex({ idempotencyKey: 1 }, { unique: true });
  await db
    .collection("payments")
    .createIndex({ reservationId: 1, createdAt: 1 });
  await db.collection("payments").createIndex(
    { origin: 1, provider: 1, externalReference: 1 },
    {
      unique: true,
      partialFilterExpression: {
        origin: "online",
        provider: { $type: "string" },
        externalReference: { $type: "string" },
      },
    },
  );
}
export function createDatabaseClient(uri) {
  configureMongoDns();
  return new MongoClient(uri, {
    serverSelectionTimeoutMS: 10000,
    maxPoolSize: 10,
    minPoolSize: 0,
    maxIdleTimeMS: 60000,
  });
}

export async function connectDatabase(uri, databaseName) {
  let client;
  try {
    client = createDatabaseClient(uri);
  } catch (error) {
    throw withStartupStage("mongo_client", error);
  }
  try {
    await client.connect();
  } catch (error) {
    await client.close().catch(() => {});
    throw withStartupStage("mongo_connect", error);
  }
  try {
    const db = client.db(databaseName);
    await initializeDatabase(client, db);
    return { client, db };
  } catch (error) {
    await client.close().catch(() => {});
    throw withStartupStage("mongo_initialize", error);
  }
}
