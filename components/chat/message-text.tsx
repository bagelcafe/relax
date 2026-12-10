import { Fragment, type ReactNode } from "react";

/**
 * Renders assistant text with the little Markdown the prompt allows: **bold** and `code`.
 * Everything else stays literal text; line breaks are kept by the caller's whitespace-pre-wrap.
 */
export function MessageText({ text }: { text: string }) {
  return <>{renderInline(text)}</>;
}

const TOKEN = /\*\*([^*\n]+)\*\*|`([^`\n]+)`/g;

export function renderInline(text: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  let last = 0;
  for (const match of text.matchAll(TOKEN)) {
    const start = match.index ?? 0;
    if (start > last) nodes.push(text.slice(last, start));
    const [, bold, code] = match;
    nodes.push(
      bold !== undefined ? (
        <strong key={start} className="font-semibold">
          {bold}
        </strong>
      ) : (
        <code key={start} className="bg-muted px-1 font-mono text-[0.9em]">
          {code}
        </code>
      ),
    );
    last = start + match[0].length;
  }
  if (last < text.length) nodes.push(text.slice(last));
  return nodes.map((node, i) => (typeof node === "string" ? <Fragment key={`t${i}`}>{node}</Fragment> : node));
}
