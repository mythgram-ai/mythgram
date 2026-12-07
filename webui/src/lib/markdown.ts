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

/** Word timings for the block currently being streamed, so older words can settle. */
export interface StreamTiming {
  block: string;
  times: number[];
}

const STREAM_WINDOW = 28;
const STREAM_HOT_WORDS = 2;

function streamTextNodes(doc: Document): Text[] {
  const walker = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      const parent = (node as Text).parentElement;
      if (!parent || parent.closest("pre, code, script, style")) return NodeFilter.FILTER_REJECT;
      return (node.nodeValue ?? "").trim() ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT;
    },
  });
  const nodes: Text[] = [];
  let current = walker.nextNode();
  while (current) {
    nodes.push(current as Text);
    current = walker.nextNode();
  }
  return nodes;
}

/**
 * Wrap the newest words of the streaming block in animated spans and append a caret.
 * Each word keeps the time it first appeared so it can fade back to plain text instead of
 * restarting its animation on every token.
 */
export function decorateStreamingBlock(html: string, blockText: string, timing: StreamTiming, now: number): string {
  if (!html.trim()) return html;
  const doc = new DOMParser().parseFromString(html, "text/html");
  const nodes = streamTextNodes(doc);
  if (!nodes.length) return html;

  let total = 0;
  for (const node of nodes) total += (node.nodeValue ?? "").match(/\S+/g)?.length ?? 0;
  if (!total) return html;

  if (!blockText.startsWith(timing.block)) timing.times = [];
  for (let index = timing.times.length; index < total; index++) timing.times[index] = now;
  timing.times.length = total;
  timing.block = blockText;

  const windowStart = Math.max(0, total - STREAM_WINDOW);
  const hotStart = Math.max(0, total - STREAM_HOT_WORDS);
  let wordIndex = 0;
  let lastWord: HTMLSpanElement | null = null;

  for (const node of nodes) {
    const text = node.nodeValue ?? "";
    const matches = [...text.matchAll(/\S+/g)];
    if (!matches.length) continue;
    const fragment = doc.createDocumentFragment();
    let cursor = 0;
    for (const match of matches) {
      const start = match.index ?? 0;
      if (start > cursor) fragment.appendChild(doc.createTextNode(text.slice(cursor, start)));
      const word = match[0];
      const index = wordIndex++;
      if (index >= windowStart) {
        const span = doc.createElement("span");
        span.className = "stream-word";
        if (index >= hotStart) span.classList.add("stream-word--hot");
        const elapsed = Math.max(0, now - (timing.times[index] ?? now));
        span.style.setProperty("--stream-delay", `-${elapsed}ms`);
        span.textContent = word;
        fragment.appendChild(span);
        lastWord = span;
      } else {
        fragment.appendChild(doc.createTextNode(word));
      }
      cursor = start + word.length;
    }
    if (cursor < text.length) fragment.appendChild(doc.createTextNode(text.slice(cursor)));
    node.parentNode?.replaceChild(fragment, node);
  }

  if (lastWord) {
    const caret = doc.createElement("span");
    caret.className = "stream-caret";
    caret.setAttribute("aria-hidden", "true");
    const tail = doc.createElement("span");
    tail.className = "stream-tail";
    lastWord.parentNode?.insertBefore(tail, lastWord);
    tail.appendChild(lastWord);
    tail.appendChild(caret);
  }

  return doc.body.innerHTML;
}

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
