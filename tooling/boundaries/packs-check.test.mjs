import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { checkPacks, findingLine } from "./packs-check.mjs"
import { same } from "../shared/same.mjs"

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..")
same("the packs pass their rules and the page builds", await checkPacks(root), { status: 0, lines: [] })

const finding = (fromPack, file) => ({
  rule: "layout",
  file,
  line: 0,
  column: 0,
  fromPack,
  message: `${file} is not in ${fromPack}'s layout; add an entry for it to pack.yml layout; run ts-packwerk where ${file}`,
})
same(
  "a file outside every nested pack is told that only a root config file joins the root layout",
  findingLine(finding(".", "newtool/helper.ts")),
  "newtool/helper.ts:0:0  layout  newtool/helper.ts is not in .'s layout; only a config file a tool needs there joins the root pack.yml layout, and source goes in a pack (tooling/boundaries/packs-check.rule.md); run ts-packwerk where newtool/helper.ts",
)
same(
  "a file outside a nested pack's layout keeps the tool's words",
  findingLine(finding("packages/taste", "packages/taste/src/x.ts")),
  "packages/taste/src/x.ts:0:0  layout  packages/taste/src/x.ts is not in packages/taste's layout; add an entry for it to pack.yml layout; run ts-packwerk where packages/taste/src/x.ts",
)

same(
  "a door over its budget keeps the tool's words",
  findingLine({
    rule: "door_budget",
    file: "packages/agent/pack.yml",
    line: 1,
    column: 1,
    fromPack: "packages/agent",
    message:
      "packages/agent has 21 public names, over its max_public_names of 20; added since the budget was set: newName; make a name private (ts-packwerk door packages/agent lists the ones nobody uses), or raise max_public_names to 21 in packages/agent/pack.yml",
  }),
  "packages/agent/pack.yml:1:1  door_budget  packages/agent has 21 public names, over its max_public_names of 20; added since the budget was set: newName; make a name private (ts-packwerk door packages/agent lists the ones nobody uses), or raise max_public_names to 21 in packages/agent/pack.yml",
)

same(
  "a block that imports another block is told to share through a family",
  findingLine({
    rule: "unit",
    file: "packages/taste/src/blocks/plan/a/block.ts",
    line: 1,
    column: 1,
    fromPack: "packages/taste",
    message: "unit a imports b from unit b",
  }),
  "packages/taste/src/blocks/plan/a/block.ts:1:1  unit  unit a imports b from unit b; a block shares code with another block through a family: move what both need into packages/taste/src/families/<family>/, the family whose name says what it draws (tooling/boundaries/packs-check.rule.md)",
)

const folder = mkdtempSync(path.join(tmpdir(), "packs-advice-"))
const write = (file, text) => {
  const full = path.join(folder, file)
  mkdirSync(path.dirname(full), { recursive: true })
  writeFileSync(full, text)
}
write("packwerk.yml", 'include: ["**/*.ts"]\nbudget_headroom: 0.1\n')
write("package.json", "{}\n")
write("kit/pack.yml", "max_lines: 1\n")
write("kit/a.ts", "export const a = 1\n\nexport const b = 2\n")
const first = await checkPacks(folder)
const raised = first.lines.find((line) => line.includes("raise max_lines to "))
const number = raised?.match(/raise max_lines to (\d+)/)?.[1]
const drift = first.lines.find((line) => line.includes("budget_drift"))
const count = drift?.match(/sits below its count of (\d+)/)?.[1]
same("an over-budget pack is told a limit above its count", number, "10")
same("the drift finding names that same limit", drift?.match(/set it to about (\d+)/)?.[1], number)
same("a limit below its count is described as sitting below it", count !== undefined, true)
const driftLine = async (limit) => {
  write("kit/pack.yml", `max_lines: ${limit}\n`)
  return (await checkPacks(folder)).lines.find((line) => line.includes("budget_drift"))
}
same(
  "a limit equal to its count is described as sitting at it",
  (await driftLine(count))?.includes("sits at its count"),
  true,
)
same(
  "a limit far above its count is described as sitting far above it",
  (await driftLine("40"))?.includes("sits far above its count"),
  true,
)
write("kit/pack.yml", `max_lines: ${number}\n`)
same("following the printed max_lines advice passes the next check", await checkPacks(folder), {
  status: 0,
  lines: [],
})
same(
  "the check writes a page that names the pack",
  readFileSync(path.join(folder, "test-results/packs.md"), "utf8").includes('["kit"]'),
  true,
)
rmSync(path.join(folder, "test-results/packs.md"))
mkdirSync(path.join(folder, "test-results/packs.md"))
same("a page that cannot be built fails", (await checkPacks(folder)).status, 1)
rmSync(folder, { recursive: true, force: true })

console.log("packs-check tests passed")
