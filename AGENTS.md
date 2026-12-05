# AGENTS.md — repository memory

## What this is
Mythgram: autonomous local AI agent (ReAct, native tool calling) with an Express/SSE backend and a
React+Vite web UI. Backend `:1000`, web UI `:2000`, Vite proxies `/api` (including SSE and WS).
Data lives in `.mythgram/` (SQLite + uploads), created next to the launch directory.

## Commands
- `npm run dev` — backend with tsx watch (tsx runs TS directly; there is no build step for the server)
- `npm test` — tool test suite (`tsx --test "src/tools/**/*.test.ts"`), 35 tests, real filesystem
- `npm run typecheck` — `tsc --noEmit` for backend + `webui` (TypeScript 7)
- `npm run lint` — oxlint (warnings about async Express handlers are expected; Express 5 handles them)
- `cd webui && npm run build` — production UI build into `webui/dist` (served by the backend)
- `./start.sh` / `./stop.sh` — both services; stop is portable (lsof → ss → netstat → /proc scan → pkill)

## Architecture notes
- `src/session/`: every SSE event gets a per-session monotonic `seq`; `events.ts` materializes messages
  from persisted rows + RAM tail. Clients dedupe by `seq` and resume with `?after=`/`Last-Event-ID`.
  If an exact tail can't be reconstructed the stream emits `event: reset` and the client re-snapshots.
- `src/db/`: `node:sqlite` only (never better-sqlite3). Deltas are coalesced per stream and flushed
  from a RAM buffer every 2 s by a `worker_threads` writer. `events` is `WITHOUT ROWID`.
- `src/providers/`: one file per built-in provider + `registry.ts`; `client.ts` streams OpenAI-compatible
  SSE and tolerates `content` arrays, `reasoning`/`reasoning_content`/`thinking`, and non-SSE replies.
- `src/agents/agent.ts`: ReAct loop, no iteration cap; tools come from `src/tools/index.ts` (Zod →
  JSON Schema via `z.toJSONSchema`).
- `webui/src/lib/stream.ts`: `SessionStream` owns snapshot + live events, applies at most once per
  `requestAnimationFrame`. Update messages **by id** (`update(id, patch)`) — never by object identity,
  because patched messages are new objects.
- `webui/src/lib/markdown.ts`: `marked` + GFM + highlight.js + DOMPurify, split into memoized blocks so
  streaming cost stays flat.

## Gotchas
- The chat route is `/chat/session=<id>`; parse it manually (`/chat/*` + `location.pathname`), React
  Router's `:param` matching does not handle the `session=` prefix.
- `.modal-content > *` needs `flex: none`, otherwise provider cards collapse to thin lines.
- Anything unauthenticated can't fetch models from most providers — save a key first.
