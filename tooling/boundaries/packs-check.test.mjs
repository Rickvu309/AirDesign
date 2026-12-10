import path from "node:path"
import { fileURLToPath } from "node:url"
import { checkPacks, driftOf, findingLine } from "./packs-check.mjs"
import { same } from "../shared/same.mjs"

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..")
same("the packs pass their rules and the page is current", await checkPacks(root), { status: 0, lines: [] })
same("a stale page fails", await checkPacks(root, { page: "COMMANDS.md" }), {
  status: 1,
  lines: ["COMMANDS.md is stale; run ts-packwerk docs --out COMMANDS.md"],
})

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
  "a door over its budget names the way through for a real feature",
  findingLine({
    rule: "door_budget",
    file: "packages/agent/pack.yml",
    line: 1,
    column: 1,
    fromPack: "packages/agent",
    message:
      "packages/agent has 21 public names, over its max_public_names of 20; added since the budget was set: newName; make a name private (ts-packwerk door packages/agent lists the ones nobody uses), or raise max_public_names to 21 in packages/agent/pack.yml",
  }),
  "packages/agent/pack.yml:1:1  door_budget  packages/agent has 21 public names, over its max_public_names of 20; added since the budget was set: newName; make a name private (ts-packwerk door packages/agent lists the ones nobody uses), or raise max_public_names to 21 in packages/agent/pack.yml; when a feature needs the names, set the limit about 10% above the new count and say why in the pull request body (tooling/boundaries/packs-check.rule.md)",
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

const budget = (name, limit, count) => ({ budget: name, limit, count, left: limit - count })
same(
  "a limit about 10% above its count is quiet",
  driftOf("packages/agent", budget("max_lines", 7010, 6364)),
  undefined,
)
same(
  "a limit at its exact count is named",
  driftOf("packages/agent", budget("max_lines", 6364, 6364)),
  "packages/agent/pack.yml  budget_drift  packages/agent max_lines of 6364 sits at its count of 6364; set it to about 7010, 10% above (tooling/boundaries/packs-check.rule.md)",
)
same(
  "a limit far above its count is named",
  driftOf(".", budget("max_public_names", 40, 20)),
  "pack.yml  budget_drift  . max_public_names of 40 sits far above its count of 20; set it to about 22, 10% above (tooling/boundaries/packs-check.rule.md)",
)
same("a pack with nothing counted is left alone", driftOf("scripts", budget("max_lines", 0, 0)), undefined)

console.log("packs-check tests passed")
