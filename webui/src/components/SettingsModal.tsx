import { useEffect, useMemo, useState } from "react";
import { api, formatPrice, formatTokens } from "../lib/api.ts";
import type { ModelInfo, ProviderSummary, Settings } from "../lib/types.ts";
import { IconCheck, IconChevron, IconRefresh, IconSearch, IconX } from "./Icons.tsx";

interface Props {
  onClose: () => void;
  onChanged: () => void;
}

/** Parse "128k", "1m", "200000" into a token count. */
function parseContextLimit(input: string): number | null {
  const value = input.trim().toLowerCase();
  if (!value) return null;
  const match = value.match(/^([\d.]+)\s*([km])?$/);
  if (!match) return null;
  const n = Number(match[1]);
  if (!Number.isFinite(n)) return null;
  const unit = match[2];
  if (unit === "k") return Math.round(n * 1_000);
  if (unit === "m") return Math.round(n * 1_000_000);
  return Math.round(n);
}

function ModelRow({
  model,
  selected,
  onSelect,
  providerId,
  onOverridden,
}: {
  model: ModelInfo;
  selected: boolean;
  onSelect: () => void;
  providerId: string;
  onOverridden: (models: ModelInfo[]) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [context, setContext] = useState(model.contextWindow ? String(model.contextWindow) : "");
  const [vision, setVision] = useState(model.vision === null ? "auto" : model.vision ? "yes" : "no");
  const [saving, setSaving] = useState(false);

  const save = async () => {
    setSaving(true);
    try {
      const res = await api.overrideModel(providerId, {
        modelId: model.id,
        contextWindow: parseContextLimit(context),
        vision: vision === "auto" ? null : vision === "yes",
      });
      onOverridden(res.models);
      setEditing(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <div className={`model-row${selected ? " selected" : ""}`} onClick={onSelect}>
        <span className="model-id" title={model.id}>
          {model.name || model.id}
        </span>
        <span className="model-meta">
          {model.contextWindow ? <span>{formatTokens(model.contextWindow)} ctx</span> : <span style={{ color: "#d8b45a" }}>ctx ?</span>}
          {model.vision ? <span>vision</span> : null}
          {model.inputPrice != null ? <span>{formatPrice(model.inputPrice)}/M</span> : null}
        </span>
        <button
          className="icon-btn"
          title="Set context window / vision manually"
          onClick={(e) => {
            e.stopPropagation();
            setEditing((v) => !v);
          }}
        >
          <IconChevron size={12} className={editing ? "rot90" : ""} />
        </button>
        {selected && <IconCheck size={13} />}
      </div>
      {editing && (
        <div className="section-body" style={{ borderTop: 0, paddingTop: 4 }} onClick={(e) => e.stopPropagation()}>
          <div className="row">
            <div className="field">
              <label>Context window</label>
              <input value={context} placeholder="e.g. 128k or 1m" onChange={(e) => setContext(e.target.value)} />
            </div>
            <div className="field">
              <label>Vision support</label>
              <select value={vision} onChange={(e) => setVision(e.target.value)}>
                <option value="auto">Auto (from provider)</option>
                <option value="yes">Yes</option>
                <option value="no">No</option>
              </select>
            </div>
            <button className="btn primary" disabled={saving} onClick={save}>
              {saving ? "Saving…" : "Save"}
            </button>
          </div>
          <div className="hint">Use k for thousands and m for millions. Overrides are stored locally in SQLite.</div>
        </div>
      )}
    </>
  );
}

function ProviderCard({
  provider,
  settings,
  query,
  onSelectModel,
  onProvidersChanged,
}: {
  provider: ProviderSummary;
  settings: Settings;
  query: string;
  onSelectModel: (providerId: string, modelId: string) => void;
  onProvidersChanged: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [models, setModels] = useState<ModelInfo[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [apiKey, setApiKey] = useState("");
  const [baseUrl, setBaseUrl] = useState(provider.baseUrl);
  const [modelQuery, setModelQuery] = useState("");
  const [savingKey, setSavingKey] = useState(false);

  const load = async (refresh: boolean) => {
    setLoading(true);
    setError(null);
    try {
      const res = refresh ? await api.refreshModels(provider.id) : await api.models(provider.id);
      setModels(res.models);
      if (refresh) onProvidersChanged();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (open) void load(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const saveConfig = async () => {
    setSavingKey(true);
    try {
      await api.updateProvider(provider.id, { apiKey: apiKey.trim() ? apiKey.trim() : undefined, baseUrl: baseUrl.trim() });
      setApiKey("");
      onProvidersChanged();
      await load(true);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSavingKey(false);
    }
  };

  const filtered = useMemo(() => {
    const q = (modelQuery || query).toLowerCase().trim();
    if (!q) return models;
    return models.filter((m) => m.id.toLowerCase().includes(q) || (m.name ?? "").toLowerCase().includes(q));
  }, [models, modelQuery, query]);

  const isSelected = settings.default_provider === provider.id;

  return (
    <div className="section">
      <div className="section-head" onClick={() => setOpen((v) => !v)}>
        <IconChevron size={12} className={open ? "rot90" : ""} />
        <div style={{ display: "flex", flexDirection: "column", minWidth: 0, flex: 1 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <span className="provider-name">{provider.name}</span>
            {provider.isCustom && <span className="badge">custom</span>}
            {provider.local && <span className="badge">local</span>}
            {provider.hasKey ? <span className="badge ok">key</span> : provider.requiresKey ? <span className="badge warn">no key</span> : null}
            {isSelected && <span className="badge ok">default</span>}
          </div>
          <span className="provider-sub" title={provider.baseUrl}>
            {provider.baseUrl}
          </span>
        </div>
        <span className="model-meta">{provider.modelCount ? `${provider.modelCount} models` : "no models"}</span>
      </div>

      {open && (
        <div className="section-body">
          <div className="row">
            <div className="field">
              <label>Base URL</label>
              <input value={baseUrl} onChange={(e) => setBaseUrl(e.target.value)} placeholder="https://api.example.com/v1" />
            </div>
            <div className="field">
              <label>API key {provider.hasKey ? "(saved — leave blank to keep)" : "(optional)"}</label>
              <input type="password" value={apiKey} onChange={(e) => setApiKey(e.target.value)} placeholder={provider.hasKey ? "••••••••" : "sk-…"} />
            </div>
            <button className="btn" disabled={savingKey} onClick={saveConfig}>
              {savingKey ? "Saving…" : "Save"}
            </button>
            <button className="btn" disabled={loading} onClick={() => void load(true)}>
              <IconRefresh size={13} /> Fetch models
            </button>
          </div>

          {error && <div className="error-box">{error}</div>}

          <div className="search">
            <IconSearch />
            <input value={modelQuery} onChange={(e) => setModelQuery(e.target.value)} placeholder={`Search models in ${provider.name}…`} />
            {modelQuery && (
              <button className="icon-btn" onClick={() => setModelQuery("")}>
                <IconX size={12} />
              </button>
            )}
          </div>

          <div className="model-list">
            {loading && <div className="empty">Fetching models…</div>}
            {!loading && filtered.length === 0 && (
              <div className="empty">{models.length === 0 ? "No models cached. Click “Fetch models”." : "No models match your search."}</div>
            )}
            {filtered.slice(0, 400).map((model) => (
              <ModelRow
                key={model.id}
                model={model}
                providerId={provider.id}
                selected={settings.default_provider === provider.id && settings.default_model === model.id}
                onSelect={() => onSelectModel(provider.id, model.id)}
                onOverridden={setModels}
              />
            ))}
          </div>

          <div className="hint">
            Missing context window or vision info? Use the arrow on a model to enter it manually (k = thousands, m = millions).
          </div>
        </div>
      )}
    </div>
  );
}

export function SettingsModal({ onClose, onChanged }: Props) {
  const [providers, setProviders] = useState<ProviderSummary[]>([]);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [query, setQuery] = useState("");
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState({ name: "", baseUrl: "", apiKey: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [effort, setEffort] = useState("default");
  const [customEffort, setCustomEffort] = useState("");

  const reload = async () => {
    const [providersRes, settingsRes] = await Promise.all([api.providers(), api.settings()]);
    setProviders(providersRes.providers);
    setSettings(settingsRes.settings);
    setEffort(settingsRes.settings.reasoning_effort ?? "default");
    onChanged();
  };

  useEffect(() => {
    void reload();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const selectModel = async (providerId: string, modelId: string) => {
    const res = await api.saveSettings({ default_provider: providerId, default_model: modelId });
    setSettings(res.settings);
    onChanged();
  };

  const addProvider = async () => {
    if (!form.name.trim() || !form.baseUrl.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const { id } = await api.createProvider({
        name: form.name.trim(),
        baseUrl: form.baseUrl.trim(),
        apiKey: form.apiKey.trim() || null,
      });
      await api.refreshModels(id).catch(() => null);
      setForm({ name: "", baseUrl: "", apiKey: "" });
      setAdding(false);
      await reload();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const saveEffort = async (value: string) => {
    setEffort(value);
    await api.saveSettings({ reasoning_effort: value === "custom" ? customEffort || "default" : value });
    onChanged();
  };

  const filteredProviders = useMemo(() => {
    const q = query.toLowerCase().trim();
    if (!q) return providers;
    return providers.filter((p) => p.name.toLowerCase().includes(q) || p.id.includes(q) || p.baseUrl.toLowerCase().includes(q));
  }, [providers, query]);

  const effortOptions = ["default", "low", "medium", "high", "max", "custom"];

  return (
    <div className="overlay" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-nav">
          <div className="head">Settings</div>
          <button className="nav-item active">Models</button>
        </div>

        <div className="modal-body">
          <div className="modal-head">
            <h2>Models</h2>
            <div style={{ flex: 1 }} />
            <button className="btn" onClick={() => setAdding((v) => !v)}>
              {adding ? "Cancel" : "Add provider"}
            </button>
            <button className="icon-btn" onClick={onClose} title="Close">
              <IconX />
            </button>
          </div>

          <div className="modal-content">
            <div className="search">
              <IconSearch />
              <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search providers and models…" />
            </div>

            {settings && (
              <div className="row">
                <div className="field" style={{ maxWidth: 260 }}>
                  <label>Reasoning effort</label>
                  <select value={effort} onChange={(e) => void saveEffort(e.target.value)}>
                    {effortOptions.map((option) => (
                      <option key={option} value={option}>
                        {option}
                      </option>
                    ))}
                  </select>
                </div>
                {effort === "custom" && (
                  <div className="field" style={{ maxWidth: 200 }}>
                    <label>Custom value</label>
                    <input
                      value={customEffort}
                      placeholder="e.g. minimal"
                      onChange={(e) => setCustomEffort(e.target.value)}
                      onBlur={() => void saveEffort("custom")}
                    />
                  </div>
                )}
                <div className="field" style={{ maxWidth: 320 }}>
                  <label>Active model</label>
                  <input readOnly value={settings.default_model ?? "none selected"} />
                </div>
              </div>
            )}

            {adding && (
              <div className="section">
                <div className="section-head" style={{ cursor: "default" }}>
                  <span className="provider-name">New OpenAI-compatible provider</span>
                </div>
                <div className="section-body">
                  <div className="row">
                    <div className="field">
                      <label>Provider name</label>
                      <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="My provider" />
                    </div>
                    <div className="field">
                      <label>Base URL</label>
                      <input value={form.baseUrl} onChange={(e) => setForm({ ...form, baseUrl: e.target.value })} placeholder="https://api.example.com/v1" />
                    </div>
                    <div className="field">
                      <label>API key (optional)</label>
                      <input type="password" value={form.apiKey} onChange={(e) => setForm({ ...form, apiKey: e.target.value })} placeholder="sk-…" />
                    </div>
                    <button className="btn primary" disabled={busy} onClick={addProvider}>
                      {busy ? "Adding…" : "Add & fetch models"}
                    </button>
                  </div>
                  <div className="hint">
                    Models are fetched automatically from <code>/models</code>. Local providers such as Ollama and LM Studio work without a key.
                  </div>
                  {error && <div className="error-box">{error}</div>}
                </div>
              </div>
            )}

            {filteredProviders.map((provider) => (
              <ProviderCard
                key={provider.id}
                provider={provider}
                settings={settings ?? { default_provider: null, default_model: null, default_workspace: null, reasoning_effort: "default", temperature: null, max_tokens: null }}
                query={query}
                onSelectModel={selectModel}
                onProvidersChanged={() => void reload()}
              />
            ))}

            {filteredProviders.length === 0 && <div className="empty">No providers match “{query}”.</div>}

            <div className="hint">
              Mythgram talks to any OpenAI-compatible API. Built-in providers: {providers.filter((p) => !p.isCustom).length} · custom: {providers.filter((p) => p.isCustom).length}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
