import { existsSync } from "node:fs"
import path from "node:path"
import { pathToFileURL } from "node:url"
import { editTrees } from "./prove-edits.mjs"

export async function guardsBox(ctx) {
  const module = path.join(ctx.repo, "tooling/vitest/guards-on-base.mjs")
  if (!existsSync(module))
    return { status: "NOT RUN", evidence: "tooling/vitest/guards-on-base.mjs is not in this checkout (PR 3076)" }
  const trees = await editTrees(ctx)
  const { guardsOnBase } = await import(pathToFileURL(module).href)
  const { runner } = await import(pathToFileURL(path.join(ctx.repo, "tooling/land-pull/land-git.mjs")).href)
  const said = []
  const code = await guardsOnBase({
    git: runner("git", trees.head),
    base: ctx.base,
    say: (line) => said.push(line),
    folder: trees.head,
  })
  const last = said.at(-1) ?? "no answer"
  const named = said
    .filter((line) => /^(PASSES ON BASE|not judged|excused)/.test(line))
    .map((line) => `  ${line.slice(0, 400)}`)
  if (code === 0) return { status: "PASS", evidence: [last, ...named].join("\n") }
  if (code === 1) return { status: "FAIL", evidence: [last, ...named].join("\n"), rerun: "pnpm check:guards" }
  return { status: "NOT RUN", evidence: said.join(" | ").slice(0, 400) }
}
