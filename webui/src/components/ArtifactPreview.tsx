import { useEffect, useMemo, useState } from "react";
import { Code2, Download, Eye, FileText, Loader2 } from "lucide-react";
import { api } from "../lib/api.ts";
import type { Artifact } from "../lib/types.ts";
import { Markdown } from "./Markdown.tsx";

interface Props {
  artifactId: string;
  initial?: Artifact | null;
  compact?: boolean;
  className?: string;
}

const LANGUAGE: Record<string, string> = {
  js: "javascript",
  jsx: "javascript",
  ts: "typescript",
  tsx: "typescript",
  py: "python",
  rb: "ruby",
  go: "go",
  rs: "rust",
  java: "java",
  c: "c",
  h: "c",
  cpp: "cpp",
  hpp: "cpp",
  cs: "csharp",
  php: "php",
  sh: "bash",
  bash: "bash",
  zsh: "bash",
  css: "css",
  scss: "css",
  html: "html",
  xml: "xml",
  yaml: "yaml",
  yml: "yaml",
  toml: "toml",
  sql: "sql",
  md: "markdown",
  json: "json",
};

function extension(filename: string): string {
  const dot = filename.lastIndexOf(".");
  return dot >= 0 ? filename.slice(dot + 1).toLowerCase() : "";
}

function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    if (quoted) {
      if (char === '"' && text[i + 1] === '"') {
        field += '"';
        i += 1;
      } else if (char === '"') {
        quoted = false;
      } else {
        field += char;
      }
      continue;
    }
    if (char === '"') {
      quoted = true;
    } else if (char === ",") {
      row.push(field);
      field = "";
    } else if (char === "\n") {
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else if (char !== "\r") {
      field += char;
    }
  }
  if (field || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows.slice(0, 300).map((value) => value.slice(0, 40));
}

export function ArtifactPreview({ artifactId, initial, compact = false, className = "" }: Props) {
  const [artifact, setArtifact] = useState<Artifact | null>(initial ?? null);
  const [content, setContent] = useState<string | null>(null);
  const [raw, setRaw] = useState(false);
  const [loading, setLoading] = useState(!initial);
  const [error, setError] = useState<string | null>(null);

  const visual = artifact ? ["html", "design", "slides"].includes(artifact.type) : false;
  const markdownLike =
    artifact?.type === "markdown" || (artifact?.type === "docs" && ["md", "mdx", "markdown"].includes(extension(artifact.filename)));

  useEffect(() => {
    let cancelled = false;
    setArtifact(initial ?? null);
    setContent(null);
    setRaw(false);
    setError(null);
    setLoading(!initial);
    void (async () => {
      try {
        const meta = initial ? { artifact: initial } : await api.artifact(artifactId);
        if (cancelled) return;
        setArtifact(meta.artifact);
        setLoading(false);
        if (!["html", "design", "slides"].includes(meta.artifact.type)) {
          const full = await api.artifactContent(artifactId);
          if (!cancelled) setContent(full.content);
        }
      } catch (err) {
        if (!cancelled) {
          setError((err as Error).message);
          setLoading(false);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [artifactId, initial]);

  const ensureContent = async () => {
    if (content !== null) return;
    try {
      const full = await api.artifactContent(artifactId);
      setContent(full.content);
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const toggleRaw = async () => {
    if (!raw) await ensureContent();
    setRaw((value) => !value);
  };

  const csvRows = useMemo(() => (artifact?.type === "csv" && content ? parseCsv(content) : []), [artifact, content]);

  const codeLanguage = artifact ? LANGUAGE[extension(artifact.filename)] ?? "" : "";
  const bodyHeight = compact ? 210 : 420;

  return (
    <div className={`asset-preview${compact ? " compact" : ""} ${className}`.trim()}>
      <div className="asset-preview-head">
        <span className="asset-preview-icon" aria-hidden="true">
          <FileText size={15} />
        </span>
        <span className="asset-preview-title" title={artifact?.file ?? artifactId}>
          {artifact?.title ?? "Artifact"}
        </span>
        <span className="asset-badge">{artifact?.type ?? "artifact"}</span>
        <span className="asset-preview-actions">
          <button
            type="button"
            className={`asset-action${raw ? " active" : ""}`}
            onClick={() => void toggleRaw()}
            title={raw ? "Show rendered view" : "Show raw content"}
            aria-pressed={raw}
          >
            {raw ? <Eye size={14} /> : <Code2 size={14} />}
            <span>{raw ? "Rendered" : "Raw"}</span>
          </button>
          <a className="asset-action" href={`/api/artifacts/${encodeURIComponent(artifactId)}/download`} title="Download artifact">
            <Download size={14} />
          </a>
        </span>
      </div>

      {error && <div className="error-box asset-error">{error}</div>}
      {loading ? (
        <div className="asset-loading">
          <Loader2 size={16} className="spin" /> Loading artifact…
        </div>
      ) : (
        <div className="asset-preview-body" style={{ height: bodyHeight }}>
          {raw ? (
            <pre className="asset-raw">{content ?? ""}</pre>
          ) : visual && artifact ? (
            <iframe
              className="asset-frame"
              title={artifact.title}
              src={`/api/artifacts/${encodeURIComponent(artifact.id)}/raw`}
              sandbox="allow-scripts allow-forms allow-modals allow-popups"
            />
          ) : markdownLike && content !== null ? (
            <div className="asset-markdown">
              <Markdown text={content} />
            </div>
          ) : artifact?.type === "csv" && content !== null ? (
            <div className="asset-table-wrap">
              <table className="asset-table">
                <tbody>
                  {csvRows.map((row, rowIndex) => (
                    <tr key={rowIndex}>
                      {row.map((cell, cellIndex) =>
                        rowIndex === 0 ? (
                          <th key={cellIndex}>{cell}</th>
                        ) : (
                          <td key={cellIndex}>{cell}</td>
                        ),
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : artifact?.type === "json" && content !== null ? (
            <pre className="asset-raw">{(() => {
              try {
                return JSON.stringify(JSON.parse(content), null, 2);
              } catch {
                return content;
              }
            })()}</pre>
          ) : artifact?.type === "code_file" && content !== null ? (
            <div className="asset-code">
              <Markdown text={`\`\`\`${codeLanguage}\n${content}\n\`\`\``} />
            </div>
          ) : (
            <pre className="asset-raw">{content ?? "Preview unavailable."}</pre>
          )}
        </div>
      )}
    </div>
  );
}
