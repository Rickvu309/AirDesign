import { checkSteps } from "../check/check-steps.mjs"
import { harness, same } from "./land-harness.mjs"

const finding =
  "packages/taste/src/tree/build-budget.ts:12 CallBudget is exported and no other file reads it. Remove the export keyword."

const dead = harness({
  changed: "packages/taste/src/tree/build-budget.ts\n",
  beforePush: { status: 1, output: `${finding}\n` },
})
same("a change to product source that adds dead code stops before the push", await dead.run(), 1)
same(
  "pnpm land ran the dead-code check and pushed nothing",
  [dead.log.includes("before-push dead-code"), dead.log.some((line) => line.startsWith("git push"))],
  [true, false],
)
same(
  "and shows every finding with the command to run again",
  dead.said.some((line) => line.includes(finding) && line.includes("pnpm dead-code --check")),
  true,
)

const clean = harness({ changed: "packages/taste/src/tree/build-budget.ts\n" })
same("the same change with no dead code lands", await clean.run(), 0)
same(
  "the dead-code check ran before the push",
  clean.log.indexOf("before-push dead-code") < clean.log.findIndex((line) => line.startsWith("git push")),
  true,
)

const docs = harness({ changed: "docs/glossary.md\n" })
same("a change dead code cannot read lands without the check", await docs.run(), 0)
same("and runs no dead-code check", docs.log.includes("before-push dead-code"), false)

same(
  "the steps land runs before the push are chosen by the files dead code reads",
  [
    checkSteps.beforePush(["packages/doom/src/index.ts"]).map(([name]) => name),
    checkSteps.beforePush(["tooling/source-checks/dead/kept.json"]).map(([name]) => name),
    checkSteps.beforePush(["specs/undo/covers.json"]).map(([name]) => name),
    checkSteps.beforePush(["packages/doom/pack.yml"]).map(([name]) => name),
    checkSteps.beforePush(["docs/glossary.md", "packages/doom/README.md"]).map(([name]) => name),
  ],
  [["dead-code"], ["dead-code"], ["dead-code"], ["dead-code"], []],
)
same(
  "the gate names the command land runs for it on its closing line",
  [
    checkSteps
      .skippedByGate(["packages/doom/src/index.ts"])
      .includes("dead-code (pnpm land runs pnpm dead-code --check before the push)"),
    checkSteps.skippedByGate(["docs/glossary.md"]).includes("dead-code"),
  ],
  [true, true],
)
