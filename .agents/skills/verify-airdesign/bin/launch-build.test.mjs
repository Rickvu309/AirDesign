import { describe, expect, it } from "vitest"
import { buildFailure } from "./launch-build.mjs"

const filter = ["--filter", "@airdesign/api...", "run", "build"]

const taste = [
  "packages/catalog build$ tsc -b",
  "packages/catalog build: Done",
  "packages/taste build: src/blocks/threat-model.ts(3,15): error TS6196: 'Kit' is declared but never used.",
  "packages/taste build: src/threat-model-block.test.ts(5,7): error TS6133: 'deck' is declared but its value is never read.",
  "packages/taste build: Failed",
  "[ELIFECYCLE] Command failed with exit code 2.",
  "Error: ERR_PNPM_RECURSIVE_RUN_FIRST_FAIL",
  '  × "pnpm recursive run" failed in /data/worktree/packages/taste',
  "",
].join("\n")

describe("buildFailure", () => {
  it("puts the first compiler errors in the message, so the agent need not open the log", () => {
    expect(buildFailure(taste, filter, "/run/build.log")).toBe(
      [
        "build failed: pnpm --filter @airdesign/api... run build. Log: /run/build.log",
        "packages/taste build: src/blocks/threat-model.ts(3,15): error TS6196: 'Kit' is declared but never used.",
        "packages/taste build: src/threat-model-block.test.ts(5,7): error TS6133: 'deck' is declared but its value is never read.",
      ].join("\n"),
    )
  })

  it("keeps at most three errors and cuts a long one", () => {
    const many = Array.from(
      { length: 5 },
      (_, at) => `web build: src/a${String(at)}.ts(1,1): error TS1: ${"x".repeat(400)}`,
    )
    const lines = buildFailure(many.join("\n"), filter, "/run/build.log").split("\n")
    expect(lines).toHaveLength(4)
    expect(lines[1]).toHaveLength(240)
  })

  it("names only the log when no line says error", () => {
    expect(buildFailure("Killed\n", filter, "/run/build.log")).toBe(
      "build failed: pnpm --filter @airdesign/api... run build. Log: /run/build.log",
    )
  })
})
