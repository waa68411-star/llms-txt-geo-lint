import { describe, expect, it } from "vitest";
import { extractJsonLd, validateJsonLd } from "../src/index.js";

const open = '<script type="application/ld+json">';
const script = (value: unknown) => open + JSON.stringify(value) + "</script>";
const site = { "@context": "https://schema.org", "@type": "WebSite" };

describe("extractJsonLd", () => {
  it("recognizes mixed case, MIME parameters, quoted > and bare attributes", () => {
    const html = [
      "<!doctype html>",
      "<html>",
      "<head>",
      "<SCRIPT title='x > y' TYPE=' Application/LD+JSON; charset=utf-8 '> {} </SCRIPT >",
      "<script\ntype=application/ld+json>\n[]\n</script>",
    ].join("\r\n");
    expect(extractJsonLd(html)).toEqual([
      { line: 4, text: "{}", closed: true },
      { line: 5, text: "[]", closed: true },
    ]);
  });

  it("skips comments, other script types, quoted attributes and raw text", () => {
    const fake = script(site);
    const html = [
      "<!-- " + fake + " -->",
      "<textarea>" + fake + "</textarea>",
      "<script>const example = '" + open + "'</script>",
      "<div title='" + open + "'></div>",
      "<script data-type='application/ld+json'></script>",
      "<script title='type=application/ld+json' type='application/json'></script>",
      "<script type></script>",
      "<!-- " + fake,
    ].join("\n");
    expect(extractJsonLd(html)).toEqual([]);
  });

  it("reports a truncated block even if its JSON is complete", () => {
    expect(validateJsonLd("\n" + open + "{}")).toMatchObject([
      { line: 2, severity: "error", code: "unclosed-script" },
    ]);
  });
});

describe("validateJsonLd", () => {
  it("warns when there is no JSON-LD", () => {
    expect(validateJsonLd("<html></html>")).toMatchObject([
      { code: "missing-json-ld", severity: "warning" },
    ]);
  });

  it("reports every malformed block and continues past valid scripts", () => {
    const html = [open + "bad</script>", script(site), open + "</script>"].join("\n");
    expect(validateJsonLd(html)).toMatchObject([
      { line: 1, code: "invalid-json", severity: "error" },
      { line: 3, code: "invalid-json", severity: "error" },
    ]);
  });

  it("accepts arrays, combined contexts, type lists and inherited graph contexts", () => {
    const graph = {
      "@context": [null, "https://schema.org", { name: "https://schema.org/name" }],
      "@graph": [{ "@graph": { "@type": ["WebPage", "Article"] } }, { "@type": "Person" }],
    };
    expect(validateJsonLd(script([site, graph]))).toEqual([]);
  });

  it("respects explicit context resets in graphs", () => {
    const root = { "@context": null, "@graph": [{ "@type": "Thing" }] };
    expect(validateJsonLd(script(root))).toMatchObject([{ code: "missing-context" }]);
  });

  it("treats absent search metadata as recommendations", () => {
    expect(validateJsonLd(script({ name: "Orchard" }))).toMatchObject([
      { code: "missing-context", severity: "warning" },
      { code: "missing-type", severity: "warning" },
    ]);
  });

  it.each([null, 4, [], [site, true], { "@context": {}, "@graph": [42] }])(
    "checks node shape for %j",
    (value) => {
      expect(validateJsonLd(script(value))).toMatchObject([
        { code: "invalid-nodes", severity: "error" },
      ]);
    },
  );

  it.each(["", 42, [], ["WebSite", "  "]])("rejects malformed @type %j", (type) => {
    expect(validateJsonLd(script({ ...site, "@type": type }))).toMatchObject([
      { code: "invalid-type" },
    ]);
  });

  it("rejects a malformed context entry", () => {
    expect(validateJsonLd(script({ ...site, "@context": [false] }))).toMatchObject([
      { code: "invalid-context" },
    ]);
  });
});
