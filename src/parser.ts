export interface LlmsToken {
  kind: "title" | "summary" | "base" | "section" | "item" | "text";
  line: number;
  text: string;
}

export interface FileLink {
  label: string;
  href: string;
  notes: string;
}

/** Read the structural lines of llms.txt, keeping one-based source locations. */
export function parseLlmsTxt(source: string): LlmsToken[] {
  const tokens: LlmsToken[] = [];
  let fence: string | undefined;

  for (const [index, raw] of source.split(/\r\n?|\n/).entries()) {
    const text = raw.trim();
    const line = index + 1;
    if (!text) continue;

    if (fence) {
      if (text.startsWith(fence) && /^~+$|^`+$/.test(text)) fence = undefined;
      continue;
    }

    fence = /^(?:~{3,}|`{3,})/.exec(text)?.[0];
    if (fence) {
      tokens.push({ kind: "text", line, text });
    } else if (/^#{1,2}(?:\s|$)/.test(text)) {
      const kind = text.startsWith("##") ? "section" : "title";
      const name = text
        .replace(/^#+/, "")
        .replace(/\s+#+$/, "")
        .trim();
      tokens.push({ kind, line, text: name });
    } else if (text.startsWith(">")) {
      tokens.push({ kind: "summary", line, text: text.slice(1).trim() });
    } else if (text.startsWith("Base URL:")) {
      tokens.push({ kind: "base", line, text: text.slice(9).trim() });
    } else if (/^(?:[-+*]|\d+[.)])(?:\s|$)/.test(text)) {
      tokens.push({ kind: "item", line, text: text.replace(/^\S+\s*/, "") });
    } else {
      tokens.push({ kind: "text", line, text });
    }
  }
  return tokens;
}

// Both labels and paths can contain balanced delimiters.
function findClosing(text: string, start: number, open: string, close: string): number {
  if (text[start] !== open) return -1;
  let depth = 1;
  for (let i = start + 1; i < text.length; i++) {
    if (text[i] === open) depth++;
    if (text[i] === close) depth--;
    if (depth === 0) return i;
  }
  return -1;
}

/** Parse [label](target) and optional colon-prefixed notes. */
export function parseFileLink(text: string): FileLink | null {
  const labelEnd = findClosing(text, 0, "[", "]");
  if (labelEnd < 0) return null;
  const hrefEnd = findClosing(text, labelEnd + 1, "(", ")");
  if (hrefEnd < 0) return null;
  const tail = text.slice(hrefEnd + 1).trim();
  if (tail && !tail.startsWith(":")) return null;
  return {
    label: text.slice(1, labelEnd).trim(),
    href: text.slice(labelEnd + 2, hrefEnd).trim(),
    notes: tail.slice(1).trim(),
  };
}
