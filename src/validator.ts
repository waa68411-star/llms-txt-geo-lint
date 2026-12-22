import { parseFileLink, parseLlmsTxt, type LlmsToken } from "./parser.js";
import { error, warning, type Diagnostic } from "./diagnostic.js";

function isWebLink(href: string, base?: string): boolean {
  if (!href || /[\s<>\\]/.test(href)) return false;
  if (/^[a-z][a-z\d+.-]*:/i.test(href) && !/^https?:\/\/[^/]/i.test(href)) return false;
  return URL.canParse(href, base);
}

function checkItem(item: LlmsToken, base: string): Diagnostic | undefined {
  const link = parseFileLink(item.text);
  const line = item.line;
  if (!link) {
    return error(line, "malformed-link", "Use - [label](url) with optional : notes.");
  }
  if (!link.label) {
    return error(line, "empty-label", "Give the link a descriptive label.");
  }
  if (!isWebLink(link.href, base)) {
    return error(line, "invalid-url", "Use an HTTP(S) URL or relative path.");
  }
  return undefined;
}

export function validateLlmsTxt(source: string): Diagnostic[] {
  const tokens = parseLlmsTxt(source);
  const issues: Diagnostic[] = [];
  const first = tokens[0];
  if (first?.kind !== "title" || !first.text) {
    issues.push(
      error(first?.line ?? 1, "missing-title", "Start with # and a site or project name."),
    );
  }

  // Relative links are valid even when the source is a local file.
  let base = "https://example.invalid/llms.txt";
  let hasBase = false;
  let inSummary = true;
  let hasSummary = false;
  let section: LlmsToken | undefined;
  let items = 0;

  function finishSection(): void {
    if (section && items === 0) {
      issues.push(
        warning(section.line, "empty-section", "Add a list of links under this heading."),
      );
    }
  }

  for (const token of tokens) {
    const { kind, text, line } = token;
    if (kind === "title") {
      if (token !== first) {
        issues.push(error(line, "unexpected-title", "Use a single H1 at the start."));
      }
      continue;
    }
    if (inSummary && kind === "summary") {
      hasSummary ||= Boolean(text);
      continue;
    }
    inSummary = false;

    if (kind === "section") {
      finishSection();
      section = token;
      items = 0;
      if (!text) {
        issues.push(error(line, "untitled-section", "Name this H2 section."));
      }
    } else if (kind === "base" && !section) {
      if (hasBase || !isWebLink(text)) {
        issues.push(error(line, "invalid-base", "Use one absolute HTTP(S) Base URL."));
      } else {
        base = text.endsWith("/") ? text : text + "/";
      }
      hasBase = true;
    } else if (section) {
      if (kind === "item") {
        items++;
        const issue = checkItem(token, base);
        if (issue) issues.push(issue);
      } else if (items > 0 || text.startsWith("[")) {
        issues.push(error(line, "expected-item", "Put each link in its own list item."));
      }
    }
  }
  finishSection();
  if (!hasSummary) {
    issues.push(
      warning(first?.line ?? 1, "missing-summary", "Consider a > summary after the title."),
    );
  }
  if (!section) {
    issues.push(
      warning(first?.line ?? 1, "missing-sections", "Consider grouping links under ## headings."),
    );
  }
  return issues.sort((a, b) => a.line - b.line);
}
