import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import { accessSync, constants } from "node:fs";
import { stat } from "node:fs/promises";
import type { IncomingMessage } from "node:http";
import { platform } from "node:os";
import { isAbsolute, resolve } from "node:path";
import type { Duplex } from "node:stream";
import { WebSocketServer, type WebSocket } from "ws";
import { createLogger } from "../util/logger.ts";

const log = createLogger("terminal");

interface TerminalHandle {
  write(data: string): void;
  resize(cols: number, rows: number): void;
  kill(): void;
  onData(listener: (data: string) => void): void;
  onExit(listener: () => void): void;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, Math.round(value)));
}

function isLocalHostname(name: string): boolean {
  return name === "localhost" || name === "127.0.0.1" || name === "::1";
}

/**
 * Reject cross-origin WebSocket upgrades. Browsers always send Origin; CLI clients usually do not.
 * Without this a malicious page could open a shell through the local terminal socket.
 */
export function isSameOriginRequest(req: IncomingMessage): boolean {
  const fetchSite = String(req.headers["sec-fetch-site"] ?? "").toLowerCase();
  if (fetchSite === "cross-site") return false;
  if (fetchSite === "same-origin" || fetchSite === "same-site" || fetchSite === "none") return true;
  const origin = req.headers.origin;
  if (!origin) return true;
  const host = req.headers.host;
  if (!host) return false;
  try {
    const originUrl = new URL(origin);
    if (originUrl.host === host) return true;
    const hostUrl = new URL(`http://${host}`);
    return isLocalHostname(originUrl.hostname) && isLocalHostname(hostUrl.hostname);
  } catch {
    return false;
  }
}

function shellPath(): string {
  if (process.env.SHELL) return process.env.SHELL;
  for (const candidate of ["/bin/bash", "/bin/zsh", "/bin/sh"]) {
    try {
      accessSync(candidate, constants.X_OK);
      return candidate;
    } catch {
      /* keep looking */
    }
  }
  return "/bin/sh";
}

function terminalEnv(): NodeJS.ProcessEnv {
  return {
    ...process.env,
    TERM: "xterm-256color",
    COLORTERM: "truecolor",
    LANG: process.env.LANG ?? "en_US.UTF-8",
  };
}

/** Real PTY via node-pty when its native binding is available. */
async function tryNodePty(cwd: string, cols: number, rows: number): Promise<TerminalHandle | null> {
  try {
    const pty = await import("node-pty");
    const proc = pty.spawn(shellPath(), [], {
      name: "xterm-256color",
      cols,
      rows,
      cwd,
      env: terminalEnv() as Record<string, string>,
    });
    return {
      write: (data) => proc.write(data),
      resize: (nextCols, nextRows) => {
        try {
          proc.resize(nextCols, nextRows);
        } catch {
          /* closed */
        }
      },
      kill: () => {
        try {
          proc.kill();
        } catch {
          /* already gone */
        }
      },
      onData: (listener) => proc.onData(listener),
      onExit: (listener) => proc.onExit(() => listener()),
    };
  } catch {
    return null;
  }
}

/**
 * Portable fallback: `script` allocates a real pty on Linux/macOS, so colours, prompts and
 * interactive programs still work. Windows falls back to a plain PowerShell pipe.
 */
function fallbackShell(cwd: string, cols: number, rows: number): TerminalHandle {
  let child: ChildProcessWithoutNullStreams;
  if (process.platform === "win32") {
    child = spawn("powershell.exe", ["-NoLogo", "-NoProfile"], {
      cwd,
      env: terminalEnv(),
      windowsHide: true,
    }) as ChildProcessWithoutNullStreams;
  } else {
    const args = platform() === "darwin" ? ["-q", "/dev/null", shellPath()] : ["-qfc", shellPath(), "/dev/null"];
    child = spawn("script", args, { cwd, env: terminalEnv(), detached: true }) as ChildProcessWithoutNullStreams;
  }
  child.on("error", (err) => log.warn(`terminal process failed: ${err.message}`));
  void cols;
  void rows;
  return {
    write: (data) => {
      if (child.stdin.writable) child.stdin.write(data);
    },
    resize: () => {
      // `script` exposes no resize channel without a native binding.
    },
    kill: () => {
      try {
        if (child.pid && process.platform !== "win32") process.kill(-child.pid, "SIGTERM");
        else child.kill();
      } catch {
        try {
          child.kill();
        } catch {
          /* already gone */
        }
      }
    },
    onData: (listener) => {
      child.stdout.on("data", (chunk: Buffer) => listener(chunk.toString("utf8")));
      child.stderr.on("data", (chunk: Buffer) => listener(chunk.toString("utf8")));
    },
    onExit: (listener) => child.on("exit", () => listener()),
  };
}

async function createTerminal(cwd: string, cols: number, rows: number): Promise<TerminalHandle> {
  return (await tryNodePty(cwd, cols, rows)) ?? fallbackShell(cwd, cols, rows);
}

const terminalWss = new WebSocketServer({ noServer: true });
let wired = false;

function wireTerminalServer(): void {
  if (wired) return;
  wired = true;

  terminalWss.on("connection", (ws: WebSocket, req: IncomingMessage) => {
    void (async () => {
      const url = new URL(req.url ?? "/", "http://localhost");
      const requestedCwd = url.searchParams.get("cwd") ?? process.cwd();
      const cwd = isAbsolute(requestedCwd) ? resolve(requestedCwd) : process.cwd();
      const info = await stat(cwd).catch(() => null);
      if (!info?.isDirectory()) {
        ws.send(JSON.stringify({ type: "output", data: `\r\n\x1b[31mDirectory not found: ${cwd}\x1b[0m\r\n` }));
        ws.close();
        return;
      }

      const cols = clamp(Number(url.searchParams.get("cols") ?? 100) || 100, 20, 400);
      const rows = clamp(Number(url.searchParams.get("rows") ?? 30) || 30, 5, 200);
      const terminal = await createTerminal(cwd, cols, rows);
      let closed = false;
      const stop = () => {
        if (closed) return;
        closed = true;
        terminal.kill();
      };

      terminal.onData((data) => {
        if (ws.readyState === ws.OPEN) ws.send(JSON.stringify({ type: "output", data }));
      });
      terminal.onExit(() => {
        if (ws.readyState === ws.OPEN) ws.send(JSON.stringify({ type: "exit" }));
        ws.close();
      });

      ws.send(JSON.stringify({ type: "ready", cwd }));
      ws.on("message", (raw) => {
        if (closed) return;
        let message: { type?: string; data?: string; cols?: number; rows?: number };
        try {
          message = JSON.parse(String(raw));
        } catch {
          return;
        }
        if (message.type === "input" && typeof message.data === "string") {
          terminal.write(message.data.slice(0, 1_000_000));
        } else if (message.type === "resize") {
          terminal.resize(clamp(Number(message.cols ?? cols), 20, 400), clamp(Number(message.rows ?? rows), 5, 200));
        }
      });
      ws.on("close", stop);
      ws.on("error", stop);
    })();
  });
}

/** Handle an `/api/terminal` upgrade. Returns false when the path is not ours. */
export function handleTerminalUpgrade(req: IncomingMessage, socket: Duplex, head: Buffer): boolean {
  let pathname = "";
  try {
    pathname = new URL(req.url ?? "/", "http://localhost").pathname;
  } catch {
    return false;
  }
  if (pathname !== "/api/terminal") return false;
  if (!isSameOriginRequest(req)) return false;
  wireTerminalServer();
  terminalWss.handleUpgrade(req, socket, head, (ws) => terminalWss.emit("connection", ws, req));
  return true;
}
