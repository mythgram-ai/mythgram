import { Router } from "express";
import { repo } from "../../db/repo.ts";
import {
  getModels,
  listProviderSummaries,
  refreshModels,
  resolveProvider,
  saveProviderConfig,
} from "../../providers/service.ts";
import { getProviderDef } from "../../providers/registry.ts";

export const providersRouter = Router();

providersRouter.get("/", async (_req, res, next) => {
  try {
    res.json({ providers: await listProviderSummaries() });
  } catch (err) {
    next(err);
  }
});

providersRouter.post("/", async (req, res, next) => {
  try {
    const { name, baseUrl, apiKey, modelsUrl, kind } = req.body ?? {};
    if (!name || !baseUrl) return res.status(400).json({ error: "name and baseUrl are required" });
    const id = await saveProviderConfig({ name, baseUrl, apiKey: apiKey ?? null, modelsUrl: modelsUrl ?? null, kind, isCustom: true });
    res.status(201).json({ id, provider: (await listProviderSummaries()).find((p) => p.id === id) });
  } catch (err) {
    next(err);
  }
});

providersRouter.patch("/:id", async (req, res, next) => {
  try {
    const def = getProviderDef(req.params.id);
    const existing = await repo.getProvider(req.params.id);
    if (!def && !existing) return res.status(404).json({ error: "Provider not found" });
    const { name, baseUrl, apiKey, modelsUrl, kind, enabled } = req.body ?? {};
    await saveProviderConfig({
      id: req.params.id,
      name: name ?? existing?.name ?? def?.name ?? req.params.id,
      baseUrl: baseUrl ?? existing?.base_url ?? def?.baseUrl ?? "",
      apiKey: apiKey === undefined ? undefined : apiKey,
      modelsUrl: modelsUrl === undefined ? null : modelsUrl,
      kind: kind ?? existing?.kind ?? def?.kind,
      isCustom: existing ? existing.is_custom === 1 : false,
      enabled,
    });
    if (enabled !== undefined && existing) {
      await repo.setProviderEnabled(req.params.id, Boolean(enabled));
    }
    res.json({ ok: true, providers: await listProviderSummaries() });
  } catch (err) {
    next(err);
  }
});

providersRouter.delete("/:id", async (req, res, next) => {
  try {
    const existing = await repo.getProvider(req.params.id);
    if (!existing) return res.status(404).json({ error: "Provider not found" });
    if (existing.is_custom !== 1) return res.status(400).json({ error: "Built-in providers cannot be deleted. Clear their key instead." });
    await repo.deleteProvider(req.params.id);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

providersRouter.get("/:id/models", async (req, res, next) => {
  try {
    await resolveProvider(req.params.id);
    const models = req.query.refresh === "1" ? await refreshModels(req.params.id) : await getModels(req.params.id);
    res.json({ models });
  } catch (err) {
    next(err);
  }
});

providersRouter.post("/:id/models/refresh", async (req, res, next) => {
  try {
    const models = await refreshModels(req.params.id);
    res.json({ models });
  } catch (err) {
    next(err);
  }
});

providersRouter.post("/:id/models/override", async (req, res, next) => {
  try {
    const { modelId, contextWindow, vision, maxOutput } = req.body ?? {};
    if (!modelId) return res.status(400).json({ error: "modelId is required" });
    await repo.setModelOverride(req.params.id, modelId, {
      contextWindow: typeof contextWindow === "number" ? contextWindow : null,
      vision: typeof vision === "boolean" ? vision : null,
      maxOutput: typeof maxOutput === "number" ? maxOutput : null,
    });
    res.json({ models: await getModels(req.params.id) });
  } catch (err) {
    next(err);
  }
});

providersRouter.get("/:id/config", async (req, res, next) => {
  try {
    const cfg = await resolveProvider(req.params.id);
    res.json({ ...cfg, apiKey: undefined, hasKey: Boolean(cfg.apiKey) });
  } catch (err) {
    next(err);
  }
});
