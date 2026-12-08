import { readFile } from "node:fs/promises";
import { platform } from "node:os";
import { executeTool, getTool, killSessionShells, toolSpecs, type ToolExecution } from "../tools/index.ts";
import type { ToolContext } from "../tools/types.ts";
import { streamChat } from "../providers/client.ts";
import type { ChatMessage, ModelInfo, ProviderConfig, ToolCall } from "../providers/types.ts";
import type { AgentSession } from "../session/session.ts";
import { newId } from "../util/ids.ts";
import { createLogger } from "../util/logger.ts";

const log = createLogger("agent");

let systemPromptTemplate: string | null = null;

async function loadSystemPrompt(workspace: string): Promise<string> {
  if (!systemPromptTemplate) {
    const url = new URL("./prompt/system-prompt.md", import.meta.url);
    systemPromptTemplate = await readFile(url, "utf8");
  }
  return systemPromptTemplate
    .replaceAll("${workspaceRoot}", workspace)
    .replaceAll("${platform}", `${platform()}`)
    .replaceAll("${date}", new Date().toISOString().slice(0, 10));
}

export interface AgentOptions {
  provider: ProviderConfig;
  model: ModelInfo;
  reasoningEffort?: string | null;
  temperature?: number | null;
  maxTokens?: number | null;
}

interface AccumulatedToolCall {
  id: string;
  name: string;
  args: string;
}

/**
 * ReAct agent. Thought → native tool call → observation → repeat, with no iteration cap.
 * Every token is streamed to the session the moment it arrives.
 */
export class Agent {
  constructor(
    private session: AgentSession,
    private opts: AgentOptions,
  ) {}

  async run(): Promise<void> {
    const session = this.session;
    session.running = true;
    session.resetAbortController();
    try {
      while (true) {
        const next = session.takeQueued();
        if (!next) break;
        if (!next.retry) session.pushUserMessage(next.text, next.attachments);
        if (session.title === "New chat") {
          const title = next.text.replace(/\s+/g, " ").trim().slice(0, 70) || "New chat";
          session.setTitle(title);
        }
        await this.react();
      }
      session.setStatus("idle");
    } catch (err) {
      session.clearQueue();
      if ((err as Error)?.name === "AbortError" || session.controller.signal.aborted) {
        session.setStatus("aborted");
      } else {
        log.error(`session ${session.id} failed: ${(err as Error).message}`);
        session.emit({ type: "error", message: (err as Error).message });
        session.setStatus("error");
      }
    } finally {
      session.running = false;
      session.flushDeltas();
      killSessionShells(session.id);
    }
  }

  private async react(): Promise<void> {
    const session = this.session;
    session.setStatus("running");
    const tools = toolSpecs({ vision: this.opts.model.vision });
    const system = await loadSystemPrompt(session.workspace);

    while (true) {
      if (session.controller.signal.aborted) throw new DOMException("Aborted", "AbortError");
      const messageId = newId("msg");
      session.emit({ type: "message_start", messageId, role: "assistant" });

      const assistantText: string[] = [];
      const acc = new Map<number, AccumulatedToolCall>();
      let finishReason: string | null = null;

      const messages: ChatMessage[] = [{ role: "system", content: system }, ...session.conversation];
      const stream = this.stream(messages, tools);

      for await (const chunk of stream) {
        switch (chunk.type) {
          case "text":
            assistantText.push(chunk.text);
            session.delta("text", messageId, chunk.text);
            break;
          case "reasoning":
            session.delta("reasoning", messageId, chunk.text);
            break;
          case "tool_call": {
            const current = acc.get(chunk.index) ?? { id: "", name: "", args: "" };
            if (chunk.id && !current.id) current.id = chunk.id;
            if (chunk.name) {
              if (!current.name) current.name = chunk.name;
              else if (chunk.name !== current.name && chunk.name.startsWith(current.name)) current.name = chunk.name;
            }
            if (chunk.arguments) current.args += chunk.arguments;
            acc.set(chunk.index, current);
            break;
          }
          case "usage": {
            session.addUsage(chunk.usage);
            session.emit({
              type: "usage",
              promptTokens: chunk.usage.promptTokens,
              completionTokens: chunk.usage.completionTokens,
              totalTokens: chunk.usage.totalTokens,
              cachedTokens: chunk.usage.cachedTokens,
              contextWindow: session.contextWindow,
            });
            break;
          }
          case "finish":
            finishReason = chunk.reason;
            break;
        }
      }

      session.emit({ type: "message_end", messageId, finishReason });
      session.flushDeltas();

      const calls: AccumulatedToolCall[] = [...acc.entries()]
        .sort((a, b) => a[0] - b[0])
        .map(([, c]) => ({ id: c.id || newId("call"), name: c.name, args: c.args || "{}" }))
        .filter((c) => c.name);

      const assistantMessage: ChatMessage = {
        role: "assistant",
        content: assistantText.join(""),
        ...(calls.length
          ? {
              tool_calls: calls.map((c) => ({
                id: c.id,
                type: "function" as const,
                function: { name: c.name, arguments: c.args || "{}" },
              })),
            }
          : {}),
      };
      if (assistantMessage.content || calls.length) session.conversation.push(assistantMessage);

      if (!calls.length) return;

      for (const call of calls) {
        session.emit({ type: "tool_call", messageId, toolCallId: call.id, name: call.name, args: call.args });
      }

      const results = await this.executeCalls(calls);

      for (let i = 0; i < calls.length; i++) {
        const call = calls[i];
        const res = results[i].result;
        session.emit({
          type: "tool_result",
          toolCallId: call.id,
          name: call.name,
          output: res.output,
          isError: Boolean(res.isError),
          durationMs: results[i].durationMs,
        });
        session.conversation.push({ role: "tool", tool_call_id: call.id, content: res.output });
        if (res.images?.length) {
          session.conversation.push({
            role: "user",
            content: [
              { type: "text", text: `Image returned by ${call.name}:` },
              ...res.images.map((url: string) => ({ type: "image_url" as const, image_url: { url } })),
            ],
          });
        }
      }
    }
  }

  /** Stream with automatic degradation for models that reject optional request fields. */
  private async *stream(messages: ChatMessage[], tools: ReturnType<typeof toolSpecs>) {
    let useTools = true;
    let extra: Record<string, unknown> = {};
    for (let attempt = 0; attempt < 4; attempt++) {
      try {
        yield* streamChat({
          provider: this.opts.provider,
          model: this.opts.model.id,
          messages,
          tools: useTools ? tools : undefined,
          reasoningEffort: this.opts.reasoningEffort ?? null,
          temperature: this.opts.temperature ?? undefined,
          maxTokens: this.opts.maxTokens ?? undefined,
          signal: this.session.controller.signal,
          extraBody: extra,
        });
        return;
      } catch (err: any) {
        if (err?.name === "AbortError") throw err;
        const text = String(err?.body ?? err?.message ?? "");
        const is400 = err?.status === 400 || /400/.test(String(err?.message));
        if (!is400) throw err;
        let changed = false;
        if (useTools && /tool|function/i.test(text)) {
          log.warn(`${this.opts.provider.id}/${this.opts.model.id}: tools unsupported, retrying without tools`);
          useTools = false;
          changed = true;
        }
        if (/stream_options/i.test(text)) {
          extra = { ...extra, stream_options: undefined };
          changed = true;
        }
        if (/reasoning_effort|reasoning/i.test(text) && this.opts.reasoningEffort) {
          this.opts.reasoningEffort = null;
          changed = true;
        }
        if (/max_tokens|max_completion_tokens/i.test(text) && this.opts.maxTokens) {
          this.opts.maxTokens = null;
          changed = true;
        }
        if (!changed) throw err;
      }
    }
    throw new Error("Provider rejected the request after compatibility retries");
  }

  private async executeCalls(calls: AccumulatedToolCall[]): Promise<ToolExecution[]> {
    const session = this.session;
    const ctxFor = (call: AccumulatedToolCall): ToolContext => ({
      workspace: session.workspace,
      sessionId: session.id,
      signal: session.controller.signal,
      model: { vision: this.opts.model.vision, tools: this.opts.model.tools, reasoning: this.opts.model.reasoning, contextWindow: session.contextWindow },
      onProgress: (chunk, stream) => session.toolProgress(call.id, stream, chunk),
    });

    const allReadOnly = calls.every((c) => getTool(c.name)?.readOnly);
    if (allReadOnly && calls.length > 1) {
      const { mapLimit } = await import("../util/async.ts");
      return mapLimit(calls, 8, (call) => executeTool(call.name, call.id, call.args, ctxFor(call)));
    }
    const out: ToolExecution[] = [];
    for (const call of calls) {
      if (session.controller.signal.aborted) {
        out.push({ name: call.name, callId: call.id, args: {}, result: { output: "Aborted before execution", isError: true }, durationMs: 0 });
        continue;
      }
      out.push(await executeTool(call.name, call.id, call.args, ctxFor(call)));
    }
    return out;
  }
}
