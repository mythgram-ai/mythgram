import { useEffect, useRef } from "react";
import { Terminal as XTerm } from "@xterm/xterm";
import { FitAddon } from "@xterm/addon-fit";
import "@xterm/xterm/css/xterm.css";

export function TerminalView({ cwd, active = true }: { cwd: string; active?: boolean }) {
  const host = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!active || !host.current) return;
    const term = new XTerm({
      cursorBlink: true,
      cursorStyle: "bar",
      fontFamily: '"Geist Mono", "SF Mono", Menlo, Monaco, Consolas, monospace',
      fontSize: 12.5,
      lineHeight: 1.35,
      scrollback: 8000,
      allowProposedApi: true,
      theme: {
        background: "#000000",
        foreground: "#e8e8e8",
        cursor: "#ededed",
        cursorAccent: "#000000",
        selectionBackground: "rgba(255,255,255,0.18)",
        black: "#1a1a1a",
        red: "#ff6b6b",
        green: "#5dd39e",
        yellow: "#f5d67b",
        blue: "#6ea8fe",
        magenta: "#c792ea",
        cyan: "#7fdbca",
        white: "#e8e8e8",
        brightBlack: "#5a5a5a",
        brightRed: "#ff8a8a",
        brightGreen: "#7ee2b8",
        brightYellow: "#ffe08a",
        brightBlue: "#8ab4ff",
        brightMagenta: "#d7a8ff",
        brightCyan: "#9be7db",
        brightWhite: "#ffffff",
      },
    });
    const fit = new FitAddon();
    term.loadAddon(fit);
    term.open(host.current);
    fit.fit();
    term.focus();

    const protocol = location.protocol === "https:" ? "wss" : "ws";
    const socket = new WebSocket(
      `${protocol}://${location.host}/api/terminal?cwd=${encodeURIComponent(cwd)}&cols=${term.cols}&rows=${term.rows}`,
    );

    const sendResize = () => {
      if (socket.readyState !== WebSocket.OPEN) return;
      socket.send(JSON.stringify({ type: "resize", cols: term.cols, rows: term.rows }));
    };

    socket.onopen = () => {
      fit.fit();
      sendResize();
    };
    socket.onmessage = (event) => {
      try {
        const message = JSON.parse(String(event.data)) as { type?: string; data?: string; cwd?: string };
        if (message.type === "output" && typeof message.data === "string") term.write(message.data);
        if (message.type === "ready" && message.cwd) term.write(`\x1b[90mMythgram terminal · ${message.cwd}\x1b[0m\r\n`);
        if (message.type === "exit") term.write("\r\n\x1b[90m[process exited]\x1b[0m\r\n");
      } catch {
        /* ignore malformed frames */
      }
    };
    socket.onerror = () => term.write("\r\n\x1b[31mTerminal connection failed.\x1b[0m\r\n");
    socket.onclose = () => term.write("\r\n\x1b[90m[disconnected]\x1b[0m\r\n");

    const dataListener = term.onData((data) => {
      if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify({ type: "input", data }));
    });

    const observer = new ResizeObserver(() => {
      fit.fit();
      sendResize();
    });
    observer.observe(host.current);

    return () => {
      observer.disconnect();
      dataListener.dispose();
      socket.close();
      term.dispose();
    };
  }, [cwd, active]);

  return <div className="terminal-host" ref={host} />;
}
