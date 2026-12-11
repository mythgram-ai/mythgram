import { Router } from "express";
import { repo } from "../../db/repo.ts";
import { datadir } from "../../datadir/index.ts";
import { getModels, listProviderSummaries } from "../../providers/service.ts";

export const settingsRouter = Router();

const DEFAULTS: Record<string, unknown> = {
  default_provider: null,
  default_model: null,
  default_workspace: datadir.defaultWorkspace,
  reasoning_effort: "default",
  temperature: null,
  max_tokens: null,
  pinned_sessions: [],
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

/** Accept a number or a "8k" / "1m" string; reject anything else. */
function parseTokenLimit(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value) && value > 0) return Math.round(value);
  if (typeof value !== "string") return null;
  const match = value.trim().toLowerCase().match(/^([\d.]+)\s*([km])?$/);
  if (!match) return null;
  const n = Number(match[1]);
  if (!Number.isFinite(n) || n <= 0) return null;
  const unit = match[2];
  return Math.round(n * (unit === "k" ? 1_000 : unit === "m" ? 1_000_000 : 1));
}

/** null/"" clears the setting; anything else must be a number between 0 and 2. */
function normalizeTemperature(value: unknown): number | null {
  if (value === null || value === "") return null;
  if (typeof value !== "number" && typeof value !== "string") {
    throw new Error("Temperature must be a number between 0 and 2.");
  }
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 0 || parsed > 2) {
    throw new Error("Temperature must be a number between 0 and 2.");
  }
  return Math.round(parsed * 100) / 100;
}

settingsRouter.get("/", async (_req, res, next) => {
  try {
    const settings = coerce(await repo.allSettings());
    res.json({
      settings,
      datadir: datadir.path,
      defaultWorkspace: datadir.defaultWorkspace,
      platform: process.platform,
      providers: (await listProviderSummaries()).map((p) => ({
        id: p.id,
        name: p.name,
        baseUrl: p.baseUrl,
        docsUrl: p.docsUrl,
        modelCount: p.modelCount,
        hasKey: p.hasKey,
        isCustom: p.isCustom,
      })),
    });
  } catch (err) {
    next(err);
  }
});

settingsRouter.put("/", async (req, res, next) => {
  try {
    const body = { ...(req.body ?? {}) };
    if ("temperature" in body) {
      try {
        body.temperature = normalizeTemperature(body.temperature);
      } catch (err) {
        return res.status(400).json({ error: (err as Error).message });
      }
    }
    if ("max_tokens" in body) {
      const raw = body.max_tokens;
      if (raw === null || raw === undefined || raw === "") {
        body.max_tokens = null;
      } else {
        const value = parseTokenLimit(raw);
        if (!value) {
          return res.status(400).json({ error: "Max tokens must be a positive number (e.g. 8k or 1m)." });
        }
        body.max_tokens = value;
      }
    }
    if ("default_provider" in body || "default_model" in body) {
      const current = coerce(await repo.allSettings());
      const providerId = "default_provider" in body ? body.default_provider : current.default_provider;
      const modelId = "default_model" in body ? body.default_model : current.default_model;
      if (providerId && modelId) {
        const models = await getModels(String(providerId));
        const model = models.find((m) => m.id === String(modelId));
        if (!model) {
          return res.status(400).json({
            error: `Model “${modelId}” was not found for this provider. Fetch models or add it manually before selecting it.`,
          });
        }
        const missing = [
          model.contextWindow == null ? "context limit" : null,
          model.maxOutput == null ? "output limit" : null,
          model.vision == null ? "vision support" : null,
        ].filter(Boolean);
        if (missing.length) {
          return res.status(400).json({
            error: `Model “${modelId}” is missing required metadata (${missing.join(", ")}). Set the context limit, output limit, and vision support in Settings → Models before selecting it.`,
          });
        }
      }
    }
    for (const [key, value] of Object.entries(body)) {
      if (!/^[a-z0-9_]{1,64}$/i.test(key)) continue;
      await repo.setSetting(key, value === null || value === undefined ? "" : value);
    }
    res.json({ settings: coerce(await repo.allSettings()) });
  } catch (err) {
    next(err);
  }
});
