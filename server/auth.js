import {
  randomBytes,
  scrypt as scryptCallback,
  timingSafeEqual,
} from "node:crypto";
import { promisify } from "node:util";
import { ObjectId } from "mongodb";
import { assert, secretToken } from "./domain.js";
const scrypt = promisify(scryptCallback);
export async function hashPassword(password) {
  assert(
    typeof password === "string" &&
      password.length >= 12 &&
      password.length <= 200,
    "La contraseña debe tener entre 12 y 200 caracteres.",
  );
  const salt = randomBytes(16).toString("hex");
  const hash = await scrypt(password, salt, 64, {
    N: 32768,
    maxmem: 64 * 1024 * 1024,
  });
  return `scrypt:${salt}:${hash.toString("hex")}`;
}
export async function verifyPassword(password, stored) {
  if (typeof password !== "string" || password.length > 200) return false;
  const [, salt, expected] = stored.split(":");
  const actual = await scrypt(password, salt, 64, {
    N: 32768,
    maxmem: 64 * 1024 * 1024,
  });
  return timingSafeEqual(actual, Buffer.from(expected, "hex"));
}
export async function createAdmin(db, email, password) {
  assert(
    typeof email === "string" &&
      /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) &&
      email.length <= 254,
    "Email inválido.",
  );
  const passwordHash = await hashPassword(password);
  await db
    .collection("admins")
    .insertOne({
      email: email.trim().toLowerCase(),
      passwordHash,
      role: "admin",
      enabled: true,
      createdAt: new Date(),
    });
}
export function authHandlers(db) {
  const dummyHashPromise = hashPassword(secretToken());
  async function requireAdmin(req, res, next) {
    const id = req.session.adminId;
    assert(
      id && ObjectId.isValid(id),
      "Iniciá sesión para acceder al panel.",
      401,
    );
    const admin = await db
      .collection("admins")
      .findOne({ _id: new ObjectId(id), enabled: true, role: "admin" });
    assert(admin, "No tenés permiso para esta operación.", 403);
    req.admin = admin;
    req.actor = {
      type: "admin",
      id: admin._id.toHexString(),
      email: admin.email,
    };
    next();
  }
  function csrf(req, res, next) {
    assert(
      typeof req.get("X-CSRF-Token") === "string" &&
        req.get("X-CSRF-Token") === req.session.csrf,
      "Sesión vencida. Recargá e intentá nuevamente.",
      403,
    );
    next();
  }
  async function sessionInfo(req, res) {
    req.session.csrf ||= secretToken();
    const admin = req.session.adminId
      ? await db
          .collection("admins")
          .findOne({
            _id: new ObjectId(req.session.adminId),
            enabled: true,
            role: "admin",
          })
      : null;
    res.json({
      authenticated: !!admin,
      email: admin?.email,
      csrf: req.session.csrf,
    });
  }
  async function login(req, res) {
    const email =
      typeof req.body.email === "string"
        ? req.body.email.trim().toLowerCase()
        : "";
    const admin = await db
      .collection("admins")
      .findOne({ email, enabled: true, role: "admin" });
    const valid = await verifyPassword(
      req.body.password,
      admin?.passwordHash || (await dummyHashPromise),
    );
    assert(valid && admin, "Email o contraseña incorrectos.", 401);
    await new Promise((resolve, reject) =>
      req.session.regenerate((error) => (error ? reject(error) : resolve())),
    );
    req.session.adminId = admin._id.toHexString();
    req.session.csrf = secretToken();
    await new Promise((resolve, reject) =>
      req.session.save((error) => (error ? reject(error) : resolve())),
    );
    res.json({
      authenticated: true,
      email: admin.email,
      csrf: req.session.csrf,
    });
  }
  async function logout(req, res) {
    await new Promise((resolve, reject) =>
      req.session.destroy((error) => (error ? reject(error) : resolve())),
    );
    res.clearCookie("cristal.sid", { path: "/" });
    res.json({ ok: true });
  }
  return { requireAdmin, csrf, sessionInfo, login, logout };
}
