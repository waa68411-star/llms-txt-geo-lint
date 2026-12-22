# llms-txt-geo-lint

[![CI](https://github.com/waa68411-star/llms-txt-geo-lint/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/waa68411-star/llms-txt-geo-lint/actions/workflows/ci.yml)

Check a generated `llms.txt` or the JSON-LD in a saved HTML page before deploying a site. The TypeScript library and Node.js CLI have zero runtime dependencies. All checks run offline.

## Try it locally

Use Node.js 24 or newer and npm.

```sh
git clone https://github.com/waa68411-star/llms-txt-geo-lint.git
cd llms-txt-geo-lint
npm ci
npm run build
node dist/cli.js examples/llms.txt
node dist/cli.js --html --json examples/page.html
```

A clean run prints nothing in text mode and `[]` in JSON mode. Use `-` to read from stdin.

```sh
printf '%s\n' '# Orchard' '> A fruit tree catalogue.' '## Guides' '- [](planting.md)' | node dist/cli.js -
```

```text
-:4 error empty-label  Give the link a descriptive label.
```

The command exits with `0` on success, `1` for lint errors, or `2` for invalid arguments and file errors. Add `--strict` to make warnings fail CI. Use `--help` to list options.

## What gets checked

| Input | Errors | Warnings |
| --- | --- | --- |
| [llms.txt](https://llmstxt.org/#format) | Missing or duplicate H1, invalid base URL, unnamed H2, malformed list links, empty labels, invalid web targets | Missing blockquote summary, no H2 sections, sections without list items |
| [JSON-LD in HTML](https://www.w3.org/TR/json-ld11/#embedding-json-ld-in-html-documents) | Unclosed scripts, invalid JSON, malformed node, graph, context or type values | No JSON-LD scripts, missing context or node type |

The [llms.txt proposal](https://llmstxt.org/#format) only requires a project title. The linter accepts Markdown before the first H2, an introductory paragraph per section, and links such as `- [Guide](guide.md): Getting started`. It accepts relative paths and HTTP(S) URLs. Its line parser handles ATX headings, fenced examples and single-line inline links. Reference-style links and multiline list items are outside its scope.

HTML checks inspect static `application/ld+json` scripts. They accept objects, arrays and `@graph` containers. Diagnostics point to each opening script tag. Missing `@context` and `@type` are editorial suggestions for compact search metadata. The scanner does not render JavaScript, fetch URLs, expand JSON-LD contexts, validate Schema.org properties or predict search rankings.

## Library

After building, run this from the repository root in a Node.js ES module.

```js
import { readFileSync } from "node:fs";
import { validateLlmsTxt, validateJsonLd } from "./dist/index.js";

const read = (path) => readFileSync(path, "utf8");
const docs = validateLlmsTxt(read("examples/llms.txt"));
const page = validateJsonLd(read("examples/page.html"));
console.log({ docs, page });
```

Both functions return `Diagnostic[]`. Each diagnostic includes a one-based `line`, a `severity` of `error` or `warning`, a `code` and a `message`. For custom checks, use `parseLlmsTxt` for line tokens, `parseFileLink` for an individual link after its list marker, or `extractJsonLd` for raw script bodies and locations.

To use the package in another project, run `npm pack` here and install the resulting tarball there with `npm install /path/to/llms-txt-geo-lint-0.1.0.tgz`. Import from `llms-txt-geo-lint` or run `npx --no-install llms-txt-geo-lint --help` in that project.

## Development

```sh
npm ci
npm run typecheck
npm test
npm run build
```

Vitest enforces 100% statement, branch, function and line coverage across `src/`. CI also runs the built CLI against both example files.

[MIT license](LICENSE)
