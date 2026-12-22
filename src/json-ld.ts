import { error, warning, type Diagnostic } from "./diagnostic.js";

export interface JsonLdScript {
  line: number;
  text: string;
  closed: boolean;
}

function isJsonLd(tag: string): boolean {
  // Consume whole values so data-type and quoted attributes cannot supply a type.
  const attributes = /([^\s"'<>/=]+)(?:\s*=\s*("[^"]*"|'[^']*'|[^\s>]+))?/g;
  for (const [, name, value] of tag.matchAll(attributes)) {
    if (name?.toLowerCase() === "type") {
      return /^application\/ld\+json(?:\s*;.*)?$/i.test(
        (value ?? "").replace(/^["']|["']$/g, "").trim(),
      );
    }
  }
  return false;
}

/** Scan static HTML without evaluating scripts or resolving remote contexts. */
export function extractJsonLd(html: string): JsonLdScript[] {
  const scripts: JsonLdScript[] = [];
  const tags = /<!--|<([a-z][^\s/>]*)(?:[^"'<>]|"[^"]*"|'[^']*')*>/gi;
  let line = 1;
  let cursor = 0;
  let match: RegExpExecArray | null;
  while ((match = tags.exec(html))) {
    if (match[0] === "<!--") {
      const end = html.indexOf("-->", tags.lastIndex);
      if (end < 0) break;
      tags.lastIndex = end + 3;
      continue;
    }

    const name = match[1]!.toLowerCase();
    if (!["script", "style", "textarea", "title"].includes(name)) continue;

    const close = new RegExp("</" + name + "\\s*>", "gi");
    close.lastIndex = tags.lastIndex;
    const end = close.exec(html);
    if (name === "script" && isJsonLd(match[0])) {
      line += html.slice(cursor, match.index).split(/\r\n?|\n/).length - 1;
      cursor = match.index;
      scripts.push({
        line,
        text: html.slice(tags.lastIndex, end?.index).trim(),
        closed: end !== null,
      });
    }
    if (!end) break;
    tags.lastIndex = close.lastIndex;
  }
  return scripts;
}

function isObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function isName(value: unknown): boolean {
  return typeof value === "string" && value.trim() !== "";
}

function isContext(value: unknown): boolean {
  return value === null || isName(value) || isObject(value);
}

function checkScript(script: JsonLdScript): Diagnostic[] {
  const { line, text, closed } = script;
  if (!closed) return [error(line, "unclosed-script", "Close the JSON-LD script element.")];

  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return [error(line, "invalid-json", "Expected valid JSON in this script.")];
  }

  const issues: Diagnostic[] = [];
  // Walk @graph containers iteratively, carrying the inherited context.
  const pending = [{ data, inherited: false }];
  while (pending.length) {
    const entry = pending.pop()!;
    const nodes: unknown[] = Array.isArray(entry.data) ? entry.data : [entry.data];
    if (!nodes.length || !nodes.every(isObject)) {
      issues.push(
        error(line, "invalid-nodes", "Use a JSON object or a nonempty array of objects."),
      );
      continue;
    }
    for (const node of nodes) {
      const context = node["@context"];
      if (context === undefined && !entry.inherited) {
        issues.push(
          warning(line, "missing-context", "Consider providing @context for compact terms."),
        );
      } else if (context !== undefined && ![context].flat().every(isContext)) {
        issues.push(
          error(line, "invalid-context", "Use a context URL, object, null or list of these."),
        );
      }
      if ("@graph" in node) {
        pending.push({
          data: node["@graph"],
          inherited: context === undefined ? entry.inherited : context !== null,
        });
      }
      const type = node["@type"];
      if (type === undefined) {
        if (!("@graph" in node)) {
          issues.push(warning(line, "missing-type", "Consider describing this node with @type."));
        }
      } else if (!isName(type) && !(Array.isArray(type) && type.length && type.every(isName))) {
        issues.push(error(line, "invalid-type", "Use a nonempty name or list of names for @type."));
      }
    }
  }
  return issues;
}

/** Diagnostics refer to the opening tag of each JSON-LD block. */
export function validateJsonLd(html: string): Diagnostic[] {
  const scripts = extractJsonLd(html);
  if (!scripts.length) {
    return [warning(1, "missing-json-ld", "No application/ld+json scripts found.")];
  }
  return scripts.flatMap(checkScript);
}
