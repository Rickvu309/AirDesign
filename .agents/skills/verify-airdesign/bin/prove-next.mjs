import { spawnSync } from "node:child_process"
import { unlessHeld } from "../../../../tooling/where/held.mjs"
import { againFlags } from "./prove-edits-checks.mjs"
import { rowsFor } from "./prove-sets.mjs"

export const nextCommand = (flags, verdict, held) => unlessHeld(unheldNext(flags, verdict), held)

const asked = (flags) =>
  flags.named
    ? flags.named.map((check) => (check === "views" ? `--views ${flags.views}` : `--${check}`)).join(" ")
    : `--set ${flags.set}${flags.views ? ` --views ${flags.views}` : ""}`

const unheldNext = (flags, verdict) => {
  const again = `pnpm prove ${asked(flags)}${flags.style ? ` --style ${flags.style}` : ""}${flags.format ? ` --format ${flags.format}` : ""}${flags.packs ? ` --packs ${flags.packs.join(",")}` : ""}${flags.redTest ? ` --red-test '${flags.redTest}'` : ""}${againFlags(flags)}${flags.local ? " --local" : ""}`
  const live = flags.live ? `${again} --live` : again
  if (verdict.verdict === "PASS")
    return flags.live || !rowsFor(flags).some((row) => row.live) ? "pnpm land" : `${again} --live`
  const first = verdict.boxes[0]
  if (first.evidence === "needs --live") return `${again} --live`
  if (first.evidence.startsWith("waits for")) return `none: ${first.box} ${first.evidence}`
  if (first.evidence.startsWith("interrupted")) return live
  return first.rerun ?? first.command
}

export const openPull = (repo) => {
  const ran = spawnSync("gh", ["pr", "view", "--json", "number,state,isDraft,title,body"], {
    cwd: repo,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
    timeout: 20_000,
  })
  if (ran.status !== 0) return undefined
  try {
    return JSON.parse(ran.stdout)
  } catch {
    return undefined
  }
}

export function verdictOf(results) {
  const failed = results.filter(({ status }) => status === "FAIL")
  if (failed.length > 0) return { verdict: "FAIL", boxes: failed }
  const open = results.filter(({ status }) => status !== "PASS")
  if (open.length > 0) return { verdict: "NOT PROVEN", boxes: open }
  return { verdict: "PASS", boxes: [] }
}
