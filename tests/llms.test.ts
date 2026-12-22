import { describe, expect, it } from "vitest";
import { parseFileLink, parseLlmsTxt, validateLlmsTxt } from "../src/index.js";

const header = "# Orchard\n> A catalogue of trees.\n## Guides\n";

describe("llms.txt parsing", () => {
  it("retains line numbers across a BOM, CRLFs and blank lines", () => {
    expect(parseLlmsTxt("\uFEFF# Orchard #\r\n\r\n> Trees\r\n## Help\r\n* [FAQ](faq.md)")).toEqual([
      { kind: "title", line: 1, text: "Orchard" },
      { kind: "summary", line: 3, text: "Trees" },
      { kind: "section", line: 4, text: "Help" },
      { kind: "item", line: 5, text: "[FAQ](faq.md)" },
    ]);
  });

  it.each(["~~~", "```"])("ignores examples inside %s fences", (marker) => {
    const lines = [
      "# Site",
      "> Intro",
      marker + "md",
      "# Example",
      marker + "more",
      "## Sample",
      "- broken",
      marker + marker,
      "## Guides",
      "- [How to](./guide.md)",
    ];
    expect(validateLlmsTxt(lines.join("\n"))).toEqual([]);
  });

  it("keeps balanced parentheses in the target and colons in notes", () => {
    expect(parseFileLink("[Apple](wiki/Apple_(fruit)): See also: pear")).toEqual({
      label: "Apple",
      href: "wiki/Apple_(fruit)",
      notes: "See also: pear",
    });
  });

  it("returns empty notes when omitted", () => {
    expect(parseFileLink("[Guide](/start)")).toEqual({ label: "Guide", href: "/start", notes: "" });
  });
});

describe("llms.txt checks", () => {
  it("only requires the title", () => {
    expect(validateLlmsTxt("# Orchard")).toMatchObject([
      { severity: "warning", code: "missing-summary" },
      { severity: "warning", code: "missing-sections" },
    ]);
  });

  it.each(["", "#", "#   #", "## Guides", "#No space", "intro\n# Late"])(
    "requires a nonempty initial H1 in %j",
    (source) => {
      expect(validateLlmsTxt(source)[0]).toMatchObject({
        line: 1,
        severity: "error",
        code: "missing-title",
      });
    },
  );

  it("reports a second H1 at the correct line", () => {
    expect(validateLlmsTxt(header + "# Wrong\n- [A](a)")).toMatchObject([
      { code: "unexpected-title", line: 4 },
    ]);
  });

  it.each([">", "An introduction\n> Late quote"])(
    "checks the summary position and content in %j",
    (text) => {
      expect(validateLlmsTxt("# Site\n" + text + "\n## Help\n- [A](a)")).toMatchObject([
        { code: "missing-summary", line: 1 },
      ]);
    },
  );

  it("allows preamble Markdown, multiline quotes, introductions and ordered links", () => {
    expect(
      validateLlmsTxt(
        [
          "# Orchard",
          "> First line",
          "> Second line",
          "Base URL: https://example.org/docs",
          "### What to read",
          "- Start with an overview",
          "## Guides",
          "A few short tutorials.",
          "1. [Planting](planting.md): New here?",
          "2) [Pruning](/prune?q=tip#when)",
          "## Optional",
          "+ [Research](https://example.edu/archive)",
        ].join("\n"),
      ),
    ).toEqual([]);
  });

  it("accepts relative references with an explicit directory base", () => {
    expect(
      validateLlmsTxt("# Site\n> Intro\nBase URL: https://example.org/\n## Docs\n- [A](../a)"),
    ).toEqual([]);
  });

  it.each(["relative", "ftp://example.org", "https://", "https://a\nBase URL: https://b"])(
    "rejects invalid or repeated base declarations %j",
    (base) => {
      const text = "# Site\n> Intro\nBase URL: " + base + "\n## Docs\n- [Page](/page)";
      expect(validateLlmsTxt(text)).toMatchObject([{ code: "invalid-base", severity: "error" }]);
    },
  );

  it("distinguishes nameless from empty sections, including the final one", () => {
    expect(validateLlmsTxt(header + "Introduction only.\n##\n- [A](a)\n## More")).toMatchObject([
      { code: "empty-section", line: 3, severity: "warning" },
      { code: "untitled-section", line: 5, severity: "error" },
      { code: "empty-section", line: 7, severity: "warning" },
    ]);
  });

  it.each([
    ["https://example.org", "malformed-link"],
    ["[no target]", "malformed-link"],
    ["[first] [second](/page)", "malformed-link"],
    ["[[unbalanced](/page)", "malformed-link"],
    ["[link](missing", "malformed-link"],
    ["[a](b))", "malformed-link"],
    ["[a](b) unmarked notes", "malformed-link"],
    ["[  ](/page)", "empty-label"],
    ["[empty]()", "invalid-url"],
    ["[spaces](two words)", "invalid-url"],
    ["[bad](https://)", "invalid-url"],
    ["[bad](https://example.org:bad)", "invalid-url"],
    ["[script](javascript:alert(1))", "invalid-url"],
  ])("diagnoses %s", (item, code) => {
    expect(validateLlmsTxt(header + "- " + item)).toMatchObject([
      { line: 4, code, severity: "error" },
    ]);
  });

  it("requires list markers and catches trailing prose", () => {
    expect(validateLlmsTxt(header + "[A](a)\n- [B](b)\ntrailing text")).toMatchObject([
      { code: "expected-item", line: 4 },
      { code: "expected-item", line: 6 },
    ]);
  });
});
