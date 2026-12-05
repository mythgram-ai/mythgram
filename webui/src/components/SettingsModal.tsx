import { useEffect, useMemo, useState } from "react";
import { api, formatPrice, formatTokens } from "../lib/api.ts";
import type { ModelInfo, ProviderSummary, Settings } from "../lib/types.ts";
import { IconCheck, IconChevron, IconPlus, IconRefresh, IconSearch, IconTrash, IconX } from "./Icons.tsx";

interface Props {
  onClose: () => void;
  onChanged: () => void;
}

const REASONING_PRESETS = ["default", "low", "medium", "high", "max"];

interface HeaderPair {
  key: string;
  value: string;
}

function headersToPairs(headers: Record<string, string> | null | undefined): HeaderPair[] {
  return headers ? Object.entries(headers).map(([key, value]) => ({ key, value })) : [];
}

function pairsToHeaders(pairs: HeaderPair[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const pair of pairs) if (pair.key.trim()) out[pair.key.trim()] = pair.value;
  return out;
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

function HeaderEditor({ pairs, onChange }: { pairs: HeaderPair[]; onChange: (pairs: HeaderPair[]) => void }) {
  const update = (index: number, patch: Partial<HeaderPair>) =>
    onChange(pairs.map((pair, i) => (i === index ? { ...pair, ...patch } : pair)));
  return (
    <div className="stack">
      {pairs.map((pair, index) => (
        <div className="header-pair" key={index}>
          <div className="field">
            <input
              value={pair.key}
              placeholder="Header name"
              onChange={(e) => update(index, { key: e.target.value })}
            />
          </div>
          <div className="field">
            <input
              value={pair.value}
              placeholder="Header value"
              onChange={(e) => update(index, { value: e.target.value })}
            />
          </div>
          <button
            className="icon-btn"
            title="Remove header"
            onClick={() => onChange(pairs.filter((_, i) => i !== index))}
          >
            <IconX size={13} />
          </button>
        </div>
      ))}
      <button className="btn" onClick={() => onChange([...pairs, { key: "", value: "" }])}>
        <IconPlus size={13} /> Add header
      </button>
    </div>
  );
}

function ReasoningEditor({
  enabled,
  effort,
  onToggle,
  onEffort,
}: {
  enabled: boolean;
  effort: string;
  onToggle: (enabled: boolean) => void;
  onEffort: (effort: string) => void;
}) {
  const isPreset = REASONING_PRESETS.includes(effort);
  return (
    <div className="stack">
      <label className="check-row">
        <input type="checkbox" checked={enabled} onChange={(e) => onToggle(e.target.checked)} />
        <span>Enable Reasoning Effort</span>
      </label>
      {enabled && (
        <div className="row">
          <div className="field" style={{ maxWidth: 200 }}>
            <label>Reasoning effort</label>
            <select value={isPreset ? effort : "custom"} onChange={(e) => onEffort(e.target.value === "custom" ? "" : e.target.value)}>
              {REASONING_PRESETS.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
              <option value="custom">custom</option>
            </select>
          </div>
          {!isPreset && (
            <div className="field" style={{ maxWidth: 220 }}>
              <label>Custom value</label>
              <input value={effort} placeholder="e.g. minimal" onChange={(e) => onEffort(e.target.value)} />
            </div>
          )}
        </div>
      )}
      <div className="hint">
        Sent as <code>reasoning_effort</code> on every request to this provider. “default” inherits the global
        setting; when both are default, the field is omitted.
      </div>
    </div>
  );
}

function ModelRow({
  model,
  selected,
  onSelect,
  providerId,
  onOverridden,
  onProvidersChanged,
}: {
  model: ModelInfo;
  selected: boolean;
  onSelect: () => void;
  providerId: string;
  onOverridden: (models: ModelInfo[]) => void;
  onProvidersChanged: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [pendingSelect, setPendingSelect] = useState(false);
  const [context, setContext] = useState(model.contextWindow ? String(model.contextWindow) : "");
  const [output, setOutput] = useState(model.maxOutput ? String(model.maxOutput) : "");
  const [vision, setVision] = useState(model.vision === null ? "" : model.vision ? "yes" : "no");
  const [saving, setSaving] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  const missingVision = model.vision == null;
  const incomplete = model.contextWindow == null || model.maxOutput == null || missingVision;

  const toggleEditing = () => {
    if (editing) setPendingSelect(false);
    setEditing(!editing);
    setEditError(null);
  };

  const openForMetadata = () => {
    setEditing(true);
    setPendingSelect(true);
    setEditError(null);
  };

  const save = async () => {
    const contextValue = parseContextLimit(context);
    if (!contextValue) {
      setEditError("Context limit is required (e.g. 128k or 1m).");
      return;
    }
    const outputValue = parseContextLimit(output);
    if (!outputValue) {
      setEditError("Output limit is required (e.g. 8k).");
      return;
    }
    if (vision !== "yes" && vision !== "no") {
      setEditError("Vision support is required. Choose Yes or No.");
      return;
    }
    setSaving(true);
    setEditError(null);
    try {
      const res = await api.overrideModel(providerId, {
        modelId: model.id,
        contextWindow: contextValue,
        maxOutput: outputValue,
        vision: vision === "yes",
      });
      onOverridden(res.models);
      onProvidersChanged();
      setEditing(false);
      if (pendingSelect) {
        setPendingSelect(false);
        onSelect();
      }
    } catch (err) {
      setEditError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    if (!window.confirm(`Remove manually added model “${model.id}”?`)) return;
    try {
      const res = await api.deleteModel(providerId, model.id);
      onOverridden(res.models);
      onProvidersChanged();
    } catch (err) {
      setEditError((err as Error).message);
      setEditing(true);
    }
  };

  return (
    <>
      <div
        className={`model-row${selected ? " selected" : ""}${incomplete ? " incomplete" : ""}`}
        title={incomplete ? "Set context limit, output limit, and vision support before selecting this model" : undefined}
        onClick={incomplete ? openForMetadata : onSelect}
      >
        <span className="model-id" title={model.id}>
          {model.name || model.id}
        </span>
        <span className="model-meta">
          {model.source === "manual" ? <span className="badge">manual</span> : null}
          {incomplete ? <span className="badge warn">metadata</span> : null}
          {model.contextWindow ? <span>{formatTokens(model.contextWindow)} ctx</span> : <span style={{ color: "#d8b45a" }}>ctx ?</span>}
          {model.maxOutput ? <span>{formatTokens(model.maxOutput)} out</span> : <span style={{ color: "#d8b45a" }}>out ?</span>}
          {model.vision ? <span>vision</span> : missingVision ? <span style={{ color: "#d8b45a" }}>vision ?</span> : null}
          {model.inputPrice != null ? <span>{formatPrice(model.inputPrice)}/M</span> : null}
        </span>
        <button
          className="icon-btn"
          title="Set context window / output limit / vision manually"
          onClick={(e) => {
            e.stopPropagation();
            toggleEditing();
          }}
        >
          <IconChevron size={12} className={editing ? "rot90" : ""} />
        </button>
        {model.source === "manual" ? (
          <button
            className="icon-btn"
            title="Remove manually added model"
            onClick={(e) => {
              e.stopPropagation();
              void remove();
            }}
          >
            <IconTrash size={12} />
          </button>
        ) : null}
        {selected && <IconCheck size={13} />}
      </div>
      {editing && (
        <div className="section-body" style={{ borderTop: 0, paddingTop: 4 }} onClick={(e) => e.stopPropagation()}>
          <div className="row">
            <div className="field">
              <label>Context limit (required)</label>
              <input value={context} placeholder="e.g. 128k or 1m" onChange={(e) => setContext(e.target.value)} />
            </div>
            <div className="field">
              <label>Output limit (required)</label>
              <input value={output} placeholder="e.g. 8k" onChange={(e) => setOutput(e.target.value)} />
            </div>
            <div className="field">
              <label>Vision support (required)</label>
              <select value={vision} onChange={(e) => setVision(e.target.value)}>
                <option value="">Select…</option>
                <option value="yes">Yes</option>
                <option value="no">No</option>
              </select>
            </div>
            <button className="btn primary" disabled={saving} onClick={save}>
              {saving ? "Saving…" : "Save"}
            </button>
          </div>
          <div className="hint">
            All three fields are required before this model can be selected. Use k for thousands and m for millions.
          </div>
          {editError && <div className="error-box">{editError}</div>}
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
  const [headers, setHeaders] = useState<HeaderPair[]>(() => headersToPairs(provider.headers));
  const [showHeaders, setShowHeaders] = useState(false);
  const [reasoningEnabled, setReasoningEnabled] = useState(Boolean(provider.reasoningEnabled));
  const [reasoningEffort, setReasoningEffort] = useState(provider.reasoningEffort ?? "default");
  const [manual, setManual] = useState({ id: "", context: "", output: "", vision: "no" });
  const [manualBusy, setManualBusy] = useState(false);
  const [manualError, setManualError] = useState<string | null>(null);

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
      await api.updateProvider(provider.id, {
        apiKey: apiKey.trim() ? apiKey.trim() : undefined,
        baseUrl: baseUrl.trim(),
        headers: pairsToHeaders(headers),
        reasoningEnabled,
        reasoningEffort: reasoningEnabled ? reasoningEffort.trim() || null : null,
      });
      setApiKey("");
      onProvidersChanged();
      await load(true);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSavingKey(false);
    }
  };

  const addManualModel = async () => {
    setManualError(null);
    if (!manual.id.trim()) return setManualError("Model ID is required.");
    const contextWindow = parseContextLimit(manual.context);
    if (!contextWindow) return setManualError("Context limit is required (e.g. 128k or 1m).");
    const maxOutput = parseContextLimit(manual.output);
    if (!maxOutput) return setManualError("Output limit is required (e.g. 8k).");
    setManualBusy(true);
    try {
      const res = await api.addModel(provider.id, {
        modelId: manual.id.trim(),
        contextWindow,
        maxOutput,
        vision: manual.vision === "yes",
      });
      setModels(res.models);
      setManual({ id: "", context: "", output: "", vision: "no" });
      onProvidersChanged();
    } catch (err) {
      setManualError((err as Error).message);
    } finally {
      setManualBusy(false);
    }
  };

  const filtered = useMemo(() => {
    const q = (modelQuery || query).toLowerCase().trim();
    if (!q) return models;
    return models.filter((m) => m.id.toLowerCase().includes(q) || (m.name ?? "").toLowerCase().includes(q));
  }, [models, modelQuery, query]);

  const isSelected = settings.default_provider === provider.id;
  const headerCount = Object.keys(pairsToHeaders(headers)).length;

  const toggleHeaders = () => {
    if (!showHeaders && headers.length === 0) setHeaders([{ key: "", value: "" }]);
    setShowHeaders(!showHeaders);
  };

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
            {provider.isCustom && provider.reasoningEnabled ? <span className="badge ok">reasoning</span> : null}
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

          {provider.isCustom && (
            <div className="stack">
              <div className="spread">
                <span className="subhead">Custom headers</span>
                <button className="btn" onClick={toggleHeaders}>
                  {showHeaders ? "Hide" : headerCount ? `Edit (${headerCount})` : "Add"}
                </button>
              </div>
              {showHeaders && <HeaderEditor pairs={headers} onChange={setHeaders} />}
              <div className="hint">Optional key-value headers sent on every request to this provider. Save to apply.</div>
            </div>
          )}

          {provider.isCustom && (
            <ReasoningEditor
              enabled={reasoningEnabled}
              effort={reasoningEffort}
              onToggle={setReasoningEnabled}
              onEffort={setReasoningEffort}
            />
          )}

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
              <div className="empty">{models.length === 0 ? "No models cached. Click “Fetch models” or add one manually." : "No models match your search."}</div>
            )}
            {filtered.slice(0, 400).map((model) => (
              <ModelRow
                key={model.id}
                model={model}
                providerId={provider.id}
                selected={settings.default_provider === provider.id && settings.default_model === model.id}
                onSelect={() => onSelectModel(provider.id, model.id)}
                onOverridden={setModels}
                onProvidersChanged={onProvidersChanged}
              />
            ))}
          </div>

          <div className="hint">
            Missing context window or vision info? Use the arrow on a model to enter it manually (k = thousands, m = millions).
          </div>

          {provider.isCustom && (
            <div className="manual-form">
              <span className="subhead">Add model manually</span>
              <div className="row">
                <div className="field">
                  <label>Model ID</label>
                  <input value={manual.id} onChange={(e) => setManual({ ...manual, id: e.target.value })} placeholder="e.g. my-model-v1" />
                </div>
                <div className="field">
                  <label>Context limit</label>
                  <input value={manual.context} onChange={(e) => setManual({ ...manual, context: e.target.value })} placeholder="128k or 1m" />
                </div>
                <div className="field">
                  <label>Output limit</label>
                  <input value={manual.output} onChange={(e) => setManual({ ...manual, output: e.target.value })} placeholder="8k" />
                </div>
                <div className="field" style={{ maxWidth: 130 }}>
                  <label>Vision</label>
                  <label className="check-row" style={{ height: 34 }}>
                    <input
                      type="checkbox"
                      checked={manual.vision === "yes"}
                      onChange={(e) => setManual({ ...manual, vision: e.target.checked ? "yes" : "no" })}
                    />
                    <span>{manual.vision === "yes" ? "Yes" : "No"}</span>
                  </label>
                </div>
                <button className="btn primary" disabled={manualBusy} onClick={addManualModel}>
                  {manualBusy ? "Adding…" : "Add model"}
                </button>
              </div>
              {manualError && <div className="error-box">{manualError}</div>}
              <div className="hint">
                Model ID, context limit and output limit are required. Add as many models as you need; manual models survive
                “Fetch models”.
              </div>
            </div>
          )}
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
  const [formHeaders, setFormHeaders] = useState<HeaderPair[]>([]);
  const [showFormHeaders, setShowFormHeaders] = useState(false);
  const [formReasoning, setFormReasoning] = useState(false);
  const [formEffort, setFormEffort] = useState("default");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectError, setSelectError] = useState<string | null>(null);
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
    setSelectError(null);
    try {
      const res = await api.saveSettings({ default_provider: providerId, default_model: modelId });
      setSettings(res.settings);
      onChanged();
    } catch (err) {
      setSelectError((err as Error).message);
    }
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
        headers: pairsToHeaders(formHeaders),
        reasoningEnabled: formReasoning,
        reasoningEffort: formReasoning ? formEffort.trim() || null : null,
      });
      await api.refreshModels(id).catch(() => null);
      setForm({ name: "", baseUrl: "", apiKey: "" });
      setFormHeaders([]);
      setShowFormHeaders(false);
      setFormReasoning(false);
      setFormEffort("default");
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

  const toggleFormHeaders = () => {
    if (!showFormHeaders && formHeaders.length === 0) setFormHeaders([{ key: "", value: "" }]);
    setShowFormHeaders(!showFormHeaders);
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
                  <label>Default reasoning effort</label>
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

            {selectError && <div className="error-box">{selectError}</div>}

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

                  <div className="stack">
                    <div className="spread">
                      <span className="subhead">Custom headers</span>
                      <button className="btn" onClick={toggleFormHeaders}>
                        {showFormHeaders ? "Hide" : formHeaders.length ? `Edit (${formHeaders.length})` : "Add"}
                      </button>
                    </div>
                    {showFormHeaders && <HeaderEditor pairs={formHeaders} onChange={setFormHeaders} />}
                  </div>

                  <ReasoningEditor
                    enabled={formReasoning}
                    effort={formEffort}
                    onToggle={setFormReasoning}
                    onEffort={setFormEffort}
                  />

                  <div className="hint">
                    Models are fetched automatically from <code>/models</code>. You can also add models manually after creating
                    the provider. Local providers such as Ollama and LM Studio work without a key.
                  </div>
                  {error && <div className="error-box">{error}</div>}
                </div>
              </div>
            )}

            {filteredProviders.map((provider) => (
              <ProviderCard
                key={provider.id}
                provider={provider}
                settings={settings ?? { default_provider: null, default_model: null, default_workspace: null, reasoning_effort: "default", temperature: null, max_tokens: null, pinned_sessions: [] }}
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
