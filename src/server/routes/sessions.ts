import { Router } from "express";
import { manager } from "../../session/manager.ts";
import { streamSession } from "../sse.ts";
import { repo } from "../../db/repo.ts";
import { ensureDir } from "../fsutil.ts";
import type { Attachment } from "../../session/events.ts";

export const sessionsRouter = Router();

sessionsRouter.get("/", async (_req, res) => {
  res.json({ sessions: await manager.list() });
});

sessionsRouter.post("/", async (req, res, next) => {
  try {
    const { workspace, providerId, modelId, title } = req.body ?? {};
    const defaultWorkspace = (await repo.getSetting("default_workspace")) ?? process.cwd();
    const ws = typeof workspace === "string" && workspace.trim() ? workspace.trim() : defaultWorkspace;
    const session = await manager.create({
      workspace: ws,
      providerId: providerId ?? null,
      modelId: modelId ?? null,
      title,
    });
    res.status(201).json({ session: session.snapshot() });
  } catch (err) {
    next(err);
  }
});

sessionsRouter.get("/:id", async (req, res, next) => {
  try {
    const snapshot = await manager.snapshot(req.params.id);
    if (!snapshot) return res.status(404).json({ error: "Session not found" });
    res.json(snapshot);
  } catch (err) {
    next(err);
  }
});

sessionsRouter.get("/:id/events", async (req, res, next) => {
  try {
    const session = await manager.getOrLoad(req.params.id);
    if (!session) return res.status(404).json({ error: "Session not found" });
    await streamSession(req, res, session);
  } catch (err) {
    next(err);
  }
});

sessionsRouter.post("/:id/messages", async (req, res, next) => {
  try {
    const { text, attachments } = req.body ?? {};
    if (typeof text !== "string" || !text.trim()) return res.status(400).json({ error: "text is required" });
    const session = await manager.getOrLoad(req.params.id);
    if (!session) return res.status(404).json({ error: "Session not found" });
    for (const a of (attachments ?? []) as Attachment[]) {
      if (a?.path && !a.isDirectory) await ensureDir(a.path.replace(/[\\/][^\\/]*$/, ""));
    }
    const result = await manager.start(req.params.id, text, (attachments ?? []) as Attachment[]);
    res.json({ ok: true, ...result });
  } catch (err) {
    next(err);
  }
});

sessionsRouter.post("/:id/abort", async (req, res, next) => {
  try {
    const ok = await manager.abort(req.params.id);
    res.json({ ok });
  } catch (err) {
    next(err);
  }
});

sessionsRouter.post("/:id/retry", async (req, res) => {
  try {
    res.json(await manager.retry(req.params.id));
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

sessionsRouter.patch("/:id", async (req, res, next) => {
  try {
    const { title, workspace, providerId, modelId } = req.body ?? {};
    const snapshot = await manager.update(req.params.id, { title, workspace, providerId, modelId });
    if (!snapshot) return res.status(404).json({ error: "Session not found" });
    res.json({ session: snapshot });
  } catch (err) {
    next(err);
  }
});

sessionsRouter.delete("/:id", async (req, res, next) => {
  try {
    await manager.delete(req.params.id);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});
