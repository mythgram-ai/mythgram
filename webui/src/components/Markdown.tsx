import { memo, useMemo, useRef } from "react";
import { renderBlock, splitBlocks } from "../lib/markdown.ts";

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

  return (
    <div className={`markdown-body${streaming ? " is-streaming" : ""}`}>
      {blocks.map((block, index) => (
        <div key={index} className="md-block" dangerouslySetInnerHTML={{ __html: renderBlock(block) }} />
      ))}
    </div>
  );
});
