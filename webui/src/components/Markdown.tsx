import { memo, useEffect, useMemo, useRef } from "react";
import { decorateStreamingBlock, renderBlock, splitBlocks, type StreamTiming } from "../lib/markdown.ts";

interface Props {
  text: string;
  streaming?: boolean;
}

/**
 * GitHub-style markdown. Blocks are memoized: while streaming only the last block changes, so
 * per-token cost stays constant no matter how long the message gets.
 */
export const Markdown = memo(function Markdown({ text, streaming }: Props) {
  const previous = useRef<{ text: string; blocks: string[] }>({ text: "", blocks: [] });
  const streamTiming = useRef<StreamTiming>({ block: "", times: [] });

  useEffect(() => {
    if (!streaming) streamTiming.current = { block: "", times: [] };
  }, [streaming]);

  const blocks = useMemo(() => {
    const prev = previous.current;
    if (prev.text && text.startsWith(prev.text)) {
      const tail = text.slice(prev.text.length);
      if (!tail.includes("\n\n") && prev.blocks.length) {
        // Fast path: only the final block grew.
        const next = [...prev.blocks];
        next[next.length - 1] = next[next.length - 1] + tail;
        previous.current = { text, blocks: next };
        return next;
      }
    }
    const next = splitBlocks(text);
    previous.current = { text, blocks: next };
    return next;
  }, [text]);

  const rendered = useMemo(() => {
    const last = blocks.length - 1;
    return blocks.map((block, index) => {
      const html = renderBlock(block);
      return streaming && index === last ? decorateStreamingBlock(html, block, streamTiming.current, Date.now()) : html;
    });
  }, [blocks, streaming]);

  return (
    <div className={`markdown-body${streaming ? " is-streaming" : ""}`}>
      {rendered.map((html, index) => (
        <div key={index} className="md-block" dangerouslySetInnerHTML={{ __html: html }} />
      ))}
    </div>
  );
});
