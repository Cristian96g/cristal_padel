import { Router } from "express";

// Probes must not depend on sessions or disclose database errors to callers.
export function healthRouter(db) {
  const router = Router();
  router.get("/live", (req, res) => res.json({ ok: true }));
  router.get("/", async (req, res) => {
    try {
      await db.command({ ping: 1 }, { timeoutMS: 3000 });
      res.json({ ok: true });
    } catch {
      res.status(503).json({ ok: false });
    }
  });
  return router;
}
