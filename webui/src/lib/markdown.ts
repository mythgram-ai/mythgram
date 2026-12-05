import { Marked } from "marked";
import DOMPurify from "dompurify";
import hljs from "highlight.js/lib/common";

const marked = new Marked({
  gfm: true,
  breaks: true,
  pedantic: false,
});

function escapeHtml(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function slugify(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^\w\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-");
}

marked.use({
  renderer: {
    code({ text, lang }) {
      const language = (lang ?? "").split(/\s+/)[0];
      let body: string;
      let resolved = language;
      if (language && hljs.getLanguage(language)) {
        try {
          body = hljs.highlight(text, { language, ignoreIllegals: true }).value;
        } catch {
          body = escapeHtml(text);
        }
      } else {
        const auto = language ? null : hljs.highlightAuto(text);
        resolved = auto?.language ?? "";
        body = auto ? auto.value : escapeHtml(text);
      }
      return `<div class="code-block" data-lang="${escapeHtml(resolved || "text")}"><pre><code class="hljs${resolved ? ` language-${resolved}` : ""}">${body}</code></pre></div>`;
    },
    heading({ tokens, depth }) {
      const text = this.parser.parseInline(tokens);
      const raw = tokens.map((t) => ("raw" in t ? t.raw : "")).join("");
      const id = slugify(raw || text.replace(/<[^>]+>/g, ""));
      return `<h${depth} id="${id}"><a class="heading-anchor" href="#${id}" aria-hidden="true">#</a>${text}</h${depth}>`;
    },
    link({ href, title, tokens }) {
      const text = this.parser.parseInline(tokens);
      const safe = String(href ?? "");
      const external = /^https?:/i.test(safe);
      const attrs = external ? ' target="_blank" rel="noopener noreferrer"' : "";
      return `<a href="${escapeHtml(safe)}"${title ? ` title="${escapeHtml(title)}"` : ""}${attrs}>${text}</a>`;
    },
    image({ href, title, text }) {
      return `<img src="${escapeHtml(String(href ?? ""))}" alt="${escapeHtml(text ?? "")}"${title ? ` title="${escapeHtml(title)}"` : ""} loading="lazy" />`;
    },
    checkbox({ checked }) {
      return `<input type="checkbox" disabled${checked ? " checked" : ""} />`;
    },
  },
});

const cache = new Map<string, string>();
const CACHE_LIMIT = 600;

/** Render one markdown block to sanitized HTML, memoized by source. */
export function renderBlock(block: string): string {
  const hit = cache.get(block);
  if (hit !== undefined) return hit;
  let html = "";
  try {
    html = marked.parse(block, { async: false }) as string;
  } catch {
    html = `<p>${escapeHtml(block)}</p>`;
  }
  const clean = DOMPurify.sanitize(html, {
    ADD_ATTR: ["target", "rel", "loading", "checked", "disabled", "id"],
    ADD_TAGS: ["input"],
    FORBID_TAGS: ["style", "script", "iframe"],
    FORBID_ATTR: ["onerror", "onload", "onclick"],
  });
  if (cache.size >= CACHE_LIMIT) {
    const oldest = cache.keys().next().value;
    if (oldest !== undefined) cache.delete(oldest);
  }
  cache.set(block, clean);
  return clean;
}

/**
 * Split markdown into stable blocks so only the tail is re-rendered while streaming.
 * Blank lines end a block unless a fenced code block is open or a list/quote/table continues.
 */
export function splitBlocks(text: string): string[] {
  const blocks: string[] = [];
  let current: string[] = [];
  let inFence = false;
  let fenceMarker = "";

  const isContinuation = (line: string) => /^\s*([-*+]\s|\d+\.\s|>|\||\s{2,}\S)/.test(line);

  const flush = () => {
    if (current.length) {
      blocks.push(current.join("\n"));
      current = [];
    }
  };

  const lines = text.split("\n");
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const fence = line.match(/^\s*(```+|~~~+)/);
    if (fence) {
      if (!inFence) {
        inFence = true;
        fenceMarker = fence[1][0];
      } else if (fence[1][0] === fenceMarker) {
        inFence = false;
      }
      current.push(line);
      continue;
    }
    if (inFence) {
      current.push(line);
      continue;
    }
    if (line.trim() === "") {
      const next = lines.slice(i + 1).find((l) => l.trim() !== "") ?? "";
      const prev = current[current.length - 1] ?? "";
      if (current.length && isContinuation(prev) && isContinuation(next)) {
        current.push(line);
        continue;
      }
      flush();
      continue;
    }
    current.push(line);
  }
  flush();
  return blocks;
}
