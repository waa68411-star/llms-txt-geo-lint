#!/usr/bin/env node
import { readFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { validateJsonLd, validateLlmsTxt } from "./index.js";

const usage = `Usage: llms-txt-geo-lint [--html] [--strict] [--json] <file | ->

  -          Read UTF-8 text from stdin
  --html     Check JSON-LD in static HTML instead of llms.txt
  --strict   Fail on warnings as well as errors
  --json     Print an array of diagnostics
  -h, --help Show this help`;

function run(args: string[]): number {
  const { values, positionals } = parseArgs({
    args,
    allowPositionals: true,
    options: {
      html: { type: "boolean" },
      strict: { type: "boolean" },
      json: { type: "boolean" },
      help: { type: "boolean", short: "h" },
    },
  });
  if (values.help) {
    console.log(usage);
    return 0;
  }
  const [file] = positionals;
  if (!file || positionals.length !== 1) {
    console.error(usage);
    return 2;
  }

  const text = readFileSync(file === "-" ? 0 : file, "utf8");
  const issues = values.html ? validateJsonLd(text) : validateLlmsTxt(text);
  if (values.json) {
    console.log(JSON.stringify(issues));
  } else {
    for (const { line, severity, code, message } of issues) {
      console.log(`${file}:${line} ${severity} ${code}  ${message}`);
    }
  }
  return issues.some((issue) => issue.severity === "error" || values.strict) ? 1 : 0;
}

try {
  process.exitCode = run(process.argv.slice(2));
} catch (cause) {
  console.error((cause as Error).message);
  process.exitCode = 2;
}
