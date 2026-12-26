import { MongoClient, type Db } from "mongodb";

/**
 * MongoDB connection (server-only). Set MONGODB_URI in .env.local and in Vercel's
 * Environment Variables, e.g. mongodb+srv://user:pass@cluster0.xxxxx.mongodb.net/ec4u?...
 * The database name comes from the URI path (here "ec4u").
 */

export const mongoEnabled = () => Boolean(process.env.MONGODB_URI);

type Cached = { client?: MongoClient; db?: Promise<Db> };
// On globalThis so dev hot-reloads and every route share one connection pool.
const cache: Cached = ((globalThis as { __mongo?: Cached }).__mongo ??= {});

export function getDb(): Promise<Db> {
  if (!cache.db) {
    const uri = process.env.MONGODB_URI;
    if (!uri) throw new Error("MONGODB_URI is not set.");
    const client = new MongoClient(uri, { serverSelectionTimeoutMS: 10_000, maxPoolSize: 10 });
    cache.client = client;
    cache.db = client
      .connect()
      .then(async (c) => {
        const db = c.db(); // database from the URI path
        await ensureIndexes(db);
        return db;
      })
      .catch((err) => {
        cache.db = undefined; // try again on the next request
        throw new Error(`Couldn't connect to MongoDB: ${(err as Error).message.replace(/\/\/[^@]+@/, "//***@")}`);
      });
  }
  return cache.db;
}

async function ensureIndexes(db: Db) {
  await Promise.all([
    db.collection("members").createIndex({ email: 1 }, { unique: true }),
    db.collection("members").createIndex({ id: 1 }, { unique: true }),
    db.collection("tasks").createIndex({ id: 1 }, { unique: true }),
    db.collection("tasks").createIndex({ dateKey: -1, createdAt: -1 }),
    db.collection("tasks").createIndex({ memberId: 1, dateKey: -1 }),
    db.collection("tasks").createIndex({ clientId: 1 }),
    db.collection("clients").createIndex({ id: 1 }, { unique: true }),
    db.collection("holidays").createIndex({ date: 1 }, { unique: true }),
    db.collection("leaves").createIndex({ memberId: 1, date: 1 }, { unique: true }),
    db.collection("leaves").createIndex({ date: 1 }),
    db.collection("attendance_overrides").createIndex({ memberId: 1, date: 1 }, { unique: true }),
    // Sign-in codes: one per email, removed by MongoDB once expired.
    db.collection("otps").createIndex({ email: 1 }, { unique: true }),
    db.collection("otps").createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
    db.collection("otp_sends").createIndex({ email: 1, at: -1 }),
    db.collection("otp_sends").createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
    // Bell notifications, kept 30 days.
    db.collection("notifications").createIndex({ memberId: 1, createdAt: -1 }),
    db.collection("notifications").createIndex({ createdAt: 1 }, { expireAfterSeconds: 30 * 24 * 60 * 60 }),
    // Chat: messages deleted 20 hours after sending (expiresAt is set per message).
    db.collection("chat_messages").createIndex({ room: 1, createdAt: -1 }),
    db.collection("chat_messages").createIndex({ from: 1, createdAt: -1 }),
    db.collection("chat_messages").createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
    // Phone push tokens (FCM), one row per device.
    db.collection("push_tokens").createIndex({ token: 1 }, { unique: true }),
    db.collection("push_tokens").createIndex({ memberId: 1, updatedAt: -1 }),
    db.collection("push_log").createIndex({ at: 1 }, { expireAfterSeconds: 3 * 24 * 60 * 60 }),
    db.collection("chat_reads").createIndex({ memberId: 1, room: 1 }, { unique: true }),
    // Daily reminder: one per member per day, kept 60 days.
    db.collection("reminders").createIndex({ date: 1, memberId: 1 }, { unique: true }),
    db.collection("reminders").createIndex({ at: 1 }, { expireAfterSeconds: 60 * 24 * 60 * 60 }),
    // Content calendar.
    db.collection("content_plan").createIndex({ id: 1 }, { unique: true }),
    db.collection("content_plan").createIndex({ deliverableId: 1 }, { unique: true, partialFilterExpression: { deliverableId: { $type: "string" } } }),
    db.collection("content_plan").createIndex({ date: 1 }),
    db.collection("content_plan").createIndex({ clientId: 1, date: 1 }),
    // Sheet sync: find records that still need to go to the Sheet.
    db.collection("members").createIndex({ "sheet.dirty": 1 }),
    db.collection("tasks").createIndex({ "sheet.dirty": 1 }),
  ]);
}
