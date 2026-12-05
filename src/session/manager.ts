import { db } from "../db/index.ts";
import { repo, type SessionRow } from "../db/repo.ts";
import { AgentSession, mergeRows } from "./session.ts";
import { Agent } from "../agents/agent.ts";
import { resolveProvider, getModels } from "../providers/service.ts";
import { newSessionId } from "../util/ids.ts";
import { publish, type SessionSummary } from "./bus.ts";
import { materialize, eventsToConversation, type Attachment, type MessageView } from "./events.ts";
import { killSessionShells } from "../tools/index.ts";
import { createLogger } from "../util/logger.ts";
import type { ModelInfo } from "../providers/types.ts";

const log = createLogger("manager");
const FLUSH_INTERVAL_MS = 2000;
const SNAPSHOT_EVENT_LIMIT = 500_000;

class SessionManager {
  private sessions = new Map<string, AgentSession>();
  private flushTimer: NodeJS.Timeout | null = null;
  private lastPersistedStatus = new Map<string, string>();
  private snapshotCache = new Map<string, { seq: number; messages: MessageView[] }>();

  async init() {
    const interrupted = await repo.markRunningInterrupted();
    for (const id of interrupted) publish({ type: "session_status", sessionId: id, status: "interrupted" });
    if (interrupted.length) log.info(`marked ${interrupted.length} session(s) as interrupted after restart`);
    this.flushTimer = setInterval(() => void this.flushAll(), FLUSH_INTERVAL_MS);
    this.flushTimer.unref?.();
  }

  private attach(session: AgentSession) {
    session.setFlushHook(() => void this.flushSession(session).catch(() => {}));
    this.sessions.set(session.id, session);
    return session;
  }

  async getOrLoad(id: string): Promise<AgentSession | null> {
    const existing = this.sessions.get(id);
    if (existing) return existing;
    const row = await repo.getSession(id);
    if (!row) return null;
    const session = new AgentSession(row);
    const events = await repo.getEvents(id, 0, SNAPSHOT_EVENT_LIMIT);
    session.conversation = eventsToConversation(events);
    return this.attach(session);
  }

  async create(input: { workspace: string; providerId?: string | null; modelId?: string | null; title?: string; contextWindow?: number | null }) {
    const id = newSessionId();
    const providerId = input.providerId ?? (await repo.getSetting("default_provider"));
    const modelId = input.modelId ?? (await repo.getSetting("default_model"));
    await repo.createSession({
      id,
      title: input.title?.trim() || "New chat",
      workspace: input.workspace,
      providerId,
      modelId,
      contextWindow: input.contextWindow ?? null,
    });
    const row = (await repo.getSession(id))!;
    const session = this.attach(new AgentSession(row));
    publish({ type: "session_created", sessionId: id });
    this.broadcastList().catch(() => {});
    return session;
  }

  async list(): Promise<SessionSummary[]> {
    const rows = await repo.listSessions(400);
    return rows.map((row) => {
      const live = this.sessions.get(row.id);
      return {
        id: row.id,
        title: live?.title ?? row.title,
        workspace: live?.workspace ?? row.workspace,
        status: live?.status ?? row.status,
        providerId: live?.providerId ?? row.provider_id,
        modelId: live?.modelId ?? row.model_id,
        createdAt: row.created_at,
        updatedAt: live?.updatedAt ?? row.updated_at,
        totalTokens: live?.usage.total ?? row.total_tokens,
        contextWindow: live?.contextWindow ?? row.context_window,
      };
    });
  }

  async broadcastList() {
    publish({ type: "sessions", sessions: await this.list() });
  }

  /** Start (or enqueue onto) a run for this session. Returns immediately — work is background. */
  async start(id: string, text: string, attachments: Attachment[] = []) {
    const session = await this.getOrLoad(id);
    if (!session) throw new Error(`Session not found: ${id}`);
    if (session.running) {
      session.queueMessage(text, attachments);
      return { queued: true };
    }
    session.running = true;
    try {
      const opts = await this.resolveOptions(session);
      session.queueMessage(text, attachments);
      const agent = new Agent(session, opts);
      agent
        .run()
        .catch((err) => log.error(`agent crashed: ${(err as Error).message}`))
        .finally(() => {
          this.snapshotCache.delete(session.id);
          void this.flushSession(session).catch(() => {});
          void this.broadcastList().catch(() => {});
        });
      return { queued: false };
    } catch (err) {
      session.running = false;
      session.emit({ type: "error", message: (err as Error).message });
      session.setStatus("error");
      await this.flushSession(session).catch(() => {});
      throw err;
    }
  }

  private async resolveOptions(session: AgentSession) {
    const providerId = session.providerId ?? (await repo.getSetting("default_provider"));
    const modelId = session.modelId ?? (await repo.getSetting("default_model"));
    if (!providerId || !modelId) {
      throw new Error("No model configured. Open Settings → Models, choose a provider and model, then try again.");
    }
    const provider = await resolveProvider(providerId);
    let models: ModelInfo[] = await getModels(providerId);
    let model = models.find((m) => m.id === modelId);
    if (!model) {
      model = { id: modelId, name: modelId, contextWindow: session.contextWindow, vision: null };
    }
    const missing = [
      model.contextWindow == null ? "context limit" : null,
      model.maxOutput == null ? "output limit" : null,
      model.vision == null ? "vision support" : null,
    ].filter(Boolean);
    if (missing.length) {
      throw new Error(
        `Model “${modelId}” is missing required metadata (${missing.join(", ")}). Open Settings → Models and fill it in before using this model.`,
      );
    }
    if (model.contextWindow && model.contextWindow !== session.contextWindow) {
      session.contextWindow = model.contextWindow;
      await repo.updateSession(session.id, { context_window: model.contextWindow }).catch(() => {});
    }
    const reasoningSetting = (await repo.getSetting("reasoning_effort")) ?? "default";
    const reasoningAllowed = provider.isCustom ? Boolean(provider.reasoningEnabled) : true;
    const providerEffort = provider.reasoningEffort?.trim();
    const reasoningEffort = reasoningAllowed
      ? providerEffort && providerEffort !== "default"
        ? providerEffort
        : reasoningSetting
      : null;
    const tempRaw = await repo.getSetting("temperature");
    const temperature = tempRaw !== null && tempRaw !== "" ? Number(tempRaw) : null;
    const maxTokensRaw = await repo.getSetting("max_tokens");
    const globalMaxTokens = maxTokensRaw !== null && maxTokensRaw !== "" ? Number(maxTokensRaw) : null;
    // Manual/custom model output limits apply only when no global override is set.
    const maxTokens = Number.isFinite(globalMaxTokens as number)
      ? (globalMaxTokens as number)
      : provider.isCustom
        ? (model.maxOutput ?? null)
        : null;
    return {
      provider,
      model,
      reasoningEffort,
      temperature: Number.isFinite(temperature as number) ? temperature : null,
      maxTokens: Number.isFinite(maxTokens as number) ? maxTokens : null,
    };
  }

  async snapshot(id: string) {
    const session = await this.getOrLoad(id);
    if (!session) return null;
    const cached = this.snapshotCache.get(id);
    let messages: MessageView[];
    if (cached && cached.seq === session.seq) {
      messages = cached.messages;
    } else {
      const persisted = await repo.getEvents(id, 0, SNAPSHOT_EVENT_LIMIT);
      messages = materialize([...persisted, ...session.pending]);
      this.snapshotCache.set(id, { seq: session.seq, messages });
    }
    return { session: session.snapshot(), messages, lastSeq: session.seq, persistedSeq: session.persistedSeq };
  }

  async abort(id: string) {
    const session = await this.getOrLoad(id);
    if (!session) return false;
    session.abort();
    killSessionShells(id);
    session.setStatus("aborted");
    session.flushDeltas();
    await this.flushSession(session).catch(() => {});
    return true;
  }

  /** Re-run the latest user turn without appending a duplicate user message. */
  async retry(id: string) {
    const session = await this.getOrLoad(id);
    if (!session) throw new Error("Session not found.");
    if (session.running) throw new Error("Wait for the current response to finish before retrying.");

    await this.flushSession(session, true);
    const events = await repo.getEvents(id, 0, SNAPSHOT_EVENT_LIMIT);
    let lastUser: (typeof events)[number] | undefined;
    for (let i = events.length - 1; i >= 0; i--) {
      if (events[i].type === "user_message") {
        lastUser = events[i];
        break;
      }
    }
    if (!lastUser) throw new Error("There is no user message to retry.");

    let payload: { messageId?: string; text?: string; attachments?: Attachment[] } = {};
    try {
      payload = JSON.parse(lastUser.data);
    } catch {}
    if (!payload.messageId) throw new Error("Could not read the last user message.");

    const opts = await this.resolveOptions(session);
    session.conversation = eventsToConversation(events.filter((event) => event.seq < lastUser.seq));
    session.appendUserContent(payload.text ?? "", payload.attachments ?? []);
    session.emit({ type: "retry", userMessageId: payload.messageId });
    session.setStatus("running");
    session.running = true;
    session.queueMessage(payload.text ?? "", payload.attachments ?? [], true);

    const agent = new Agent(session, opts);
    agent
      .run()
      .catch((err) => log.error(`agent crashed: ${(err as Error).message}`))
      .finally(() => {
        this.snapshotCache.delete(session.id);
        void this.flushSession(session).catch(() => {});
        void this.broadcastList().catch(() => {});
      });
    return { queued: false };
  }

  async update(
    id: string,
    patch: { title?: string; workspace?: string; providerId?: string | null; modelId?: string | null },
  ) {
    const session = await this.getOrLoad(id);
    if (!session) return null;
    const dbPatch: Parameters<typeof repo.updateSession>[1] = {};
    if (patch.title) {
      session.setTitle(patch.title);
      dbPatch.title = patch.title;
    }
    if (patch.workspace) {
      session.workspace = patch.workspace;
      dbPatch.workspace = patch.workspace;
    }
    if (patch.providerId !== undefined) {
      session.providerId = patch.providerId;
      dbPatch.provider_id = patch.providerId;
    }
    if (patch.modelId !== undefined) {
      session.modelId = patch.modelId;
      dbPatch.model_id = patch.modelId;
    }
    if (patch.providerId !== undefined || patch.modelId !== undefined) {
      if (session.providerId && session.modelId) {
        const models = await getModels(session.providerId).catch(() => []);
        const model = models.find((m) => m.id === session.modelId);
        if (model) {
          session.contextWindow = model.contextWindow ?? null;
          dbPatch.context_window = model.contextWindow ?? null;
        }
      }
    }
    if (Object.keys(dbPatch).length) await repo.updateSession(id, dbPatch);
    await this.flushSession(session).catch(() => {});
    await this.broadcastList();
    return session.snapshot();
  }

  async delete(id: string) {
    const session = this.sessions.get(id);
    session?.abort();
    killSessionShells(id);
    this.sessions.delete(id);
    this.snapshotCache.delete(id);
    await repo.deleteSession(id);
    publish({ type: "session_deleted", sessionId: id });
    await this.broadcastList();
    return true;
  }

  async flushSession(session: AgentSession, force = false) {
    session.flushDeltas();
    const statusChanged = this.lastPersistedStatus.get(session.id) !== session.status;
    if (!session.pending.length && !statusChanged && !force) return;
    const rows = mergeRows(session.pending);
    const lastSeq = session.seq;
    session.pending = [];
    try {
      await db.flush(session.id, rows, lastSeq, {
        status: session.status,
        title: session.title,
        tokens: session.usage,
      });
      session.persistedSeq = lastSeq;
      this.lastPersistedStatus.set(session.id, session.status);
    } catch (err) {
      session.pending = [...rows, ...session.pending];
      log.error(`flush failed for ${session.id}: ${(err as Error).message}`);
      throw err;
    }
  }

  async flushAll() {
    await Promise.all([...this.sessions.values()].map((s) => this.flushSession(s).catch(() => {})));
  }

  async shutdown() {
    if (this.flushTimer) clearInterval(this.flushTimer);
    await this.flushAll();
    for (const session of this.sessions.values()) killSessionShells(session.id);
  }

  live(id: string) {
    return this.sessions.get(id) ?? null;
  }
}

export const manager = new SessionManager();
export type { SessionRow };
