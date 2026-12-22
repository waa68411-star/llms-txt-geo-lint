import { readFileSync } from "node:fs";
import { afterEach, expect, it, vi } from "vitest";

vi.mock("node:fs", async (importOriginal) => {
  const fs = await importOriginal<typeof import("node:fs")>();
  return { ...fs, readFileSync: vi.fn(fs.readFileSync) };
});

const originalArgs = process.argv;
const originalCode = process.exitCode;

afterEach(() => {
  process.argv = originalArgs;
  process.exitCode = originalCode;
  vi.restoreAllMocks();
});

async function invoke(...args: string[]) {
  vi.resetModules();
  process.argv = ["node", "cli.js", ...args];
  const stdout = vi.spyOn(console, "log").mockImplementation(() => {});
  const stderr = vi.spyOn(console, "error").mockImplementation(() => {});
  await import("../src/cli.js");
  return {
    code: process.exitCode,
    output: stdout.mock.calls.flat().join("\n"),
    error: stderr.mock.calls.flat().join("\n"),
  };
}

it("prints help without requiring a file", async () => {
  expect(await invoke("-h")).toMatchObject({ code: 0, output: expect.stringContaining("Usage:") });
});

it.each([[], ["one", "two"]])("rejects the wrong number of inputs (%j)", async (...args) => {
  expect(await invoke(...args)).toMatchObject({
    code: 2,
    error: expect.stringContaining("Usage:"),
  });
});

it("reports unreadable files on stderr", async () => {
  expect(await invoke("missing.txt")).toMatchObject({
    code: 2,
    error: expect.stringContaining("ENOENT"),
  });
});

it("fails on unknown flags", async () => {
  expect(await invoke("--unknown")).toMatchObject({
    code: 2,
    error: expect.stringContaining("--unknown"),
  });
});

it("checks a saved HTML file and prints machine-readable output", async () => {
  expect(await invoke("--html", "--json", "examples/page.html")).toEqual({
    code: 0,
    output: "[]",
    error: "",
  });
});

it("is quiet on clean llms.txt files", async () => {
  expect(await invoke("examples/llms.txt")).toEqual({ code: 0, output: "", error: "" });
});

it("reads stdin and reports line numbers", async () => {
  vi.mocked(readFileSync).mockReturnValueOnce("no title");
  const result = await invoke("-");
  expect(readFileSync).toHaveBeenCalledWith(0, "utf8");
  expect(result.code).toBe(1);
  expect(result.output).toContain("-:1 error missing-title");
});

it("keeps warnings nonfatal by default", async () => {
  vi.mocked(readFileSync).mockReturnValueOnce("# Orchard");
  const result = await invoke("--json", "-");
  expect(result.code).toBe(0);
  expect(JSON.parse(result.output)).toMatchObject([
    { code: "missing-summary" },
    { code: "missing-sections" },
  ]);
});

it("fails on warnings in strict mode", async () => {
  vi.mocked(readFileSync).mockReturnValueOnce("# Orchard");
  expect(await invoke("--strict", "-")).toMatchObject({ code: 1, error: "" });
});
