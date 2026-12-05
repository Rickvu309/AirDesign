import { execFileSync } from "node:child_process"
import { writeFileSync } from "node:fs"

const api = ["--filter", "@airdesign/api...", "run", "build"]
const pnpmWrapper = /ELIFECYCLE|ERR_PNPM|recursive run/

function build(repo, filter) {
  execFileSync("pnpm", filter, { cwd: repo, stdio: ["ignore", "pipe", "pipe"], maxBuffer: 1 << 28 })
}

export const buildApi = (repo) => build(repo, api)

export function buildFailure(output, filter, log) {
  const errors = output
    .split("\n")
    .filter((line) => /\berror\b/i.test(line) && !pnpmWrapper.test(line))
    .slice(0, 3)
    .map((line) => line.trim().slice(0, 240))
  return [`build failed: pnpm ${filter.join(" ")}. Log: ${log}`, ...errors].join("\n")
}

export function buildStack(repo, log) {
  for (const filter of [api, ["--filter", "web", "build"]]) {
    try {
      build(repo, filter)
    } catch (error) {
      const output = `${String(error.stdout ?? "")}${String(error.stderr ?? "")}`
      writeFileSync(log, output)
      return buildFailure(output, filter, log)
    }
  }
  return undefined
}
