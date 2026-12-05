import { Router } from "express";
import { repo } from "../../db/repo.ts";
import { datadir } from "../../datadir/index.ts";
import { listProviderSummaries } from "../../providers/service.ts";

export const settingsRouter = Router();

const DEFAULTS: Record<string, unknown> = {
  default_provider: null,
  default_model: null,
  default_workspace: datadir.defaultWorkspace,
  reasoning_effort: "default",
  temperature: null,
  max_tokens: null,
};

function coerce(raw: Record<string, string>) {
  const out: Record<string, unknown> = { ...DEFAULTS };
  for (const [key, value] of Object.entries(raw)) {
    if (value === "") {
      out[key] = null;
      continue;
    }
    try {
      out[key] = JSON.parse(value);
    } catch {
      out[key] = value;
    }
  }
  return out;
}

settingsRouter.get("/", async (_req, res, next) => {
  try {
    const settings = coerce(await repo.allSettings());
    res.json({
      settings,
      datadir: datadir.path,
      defaultWorkspace: datadir.defaultWorkspace,
      platform: process.platform,
      providers: (await listProviderSummaries()).map((p) => ({ id: p.id, name: p.name, modelCount: p.modelCount, hasKey: p.hasKey, isCustom: p.isCustom })),
    });
  } catch (err) {
    next(err);
  }
});

settingsRouter.put("/", async (req, res, next) => {
  try {
    const body = req.body ?? {};
    for (const [key, value] of Object.entries(body)) {
      if (!/^[a-z0-9_]{1,64}$/i.test(key)) continue;
      await repo.setSetting(key, value === null || value === undefined ? "" : value);
    }
    res.json({ settings: coerce(await repo.allSettings()) });
  } catch (err) {
    next(err);
  }
});
