import { scriptFolders, scriptTestsReached } from "./reached-script-tests.mjs"
import { same } from "../shared/same.mjs"

const scripts = {
  "scripts/land.mjs": ["scripts/git-files.mjs"],
  "scripts/land.test.mjs": ["scripts/land.mjs"],
  "scripts/git-files.mjs": [],
  "tooling/judge/judge-blocks.mjs": ["scripts/git-files.mjs", "tooling/judge/judge-sheet.mjs"],
  "tooling/judge/judge-blocks.test.mjs": ["tooling/judge/judge-blocks.mjs"],
  "tooling/judge/judge-sheet.mjs": [],
  "tooling/judge/judge-sheet.test.mjs": ["tooling/judge/judge-sheet.mjs"],
  "tooling/where/where.test.mjs": [],
  "tooling/judge/judge-scratch.ci.test.mjs": ["tooling/judge/judge-sheet.mjs"],
}

same(
  "scripts and every tooling folder hold scripts, a nested folder does not",
  scriptFolders([
    "scripts/land.mjs",
    "tooling/judge/judge-blocks.mjs",
    "tooling/aira-eval/aira-eval/run.mjs",
    "apps/web/a.mjs",
  ]),
  ["scripts", "tooling/judge"],
)
same(
  "a change to a tooling script reaches the tests that import it, in its folder and in scripts",
  scriptTestsReached(["tooling/judge/judge-sheet.mjs"], scripts, {}).files,
  ["tooling/judge/judge-blocks.test.mjs", "tooling/judge/judge-sheet.test.mjs"],
)
same(
  "a change to a shared script reaches tests in scripts and in tooling folders, and no other tooling test",
  scriptTestsReached(["scripts/git-files.mjs"], scripts, {}).files,
  ["scripts/land.test.mjs", "tooling/judge/judge-blocks.test.mjs"],
)
same(
  "a tooling test that reads a changed file is reached",
  scriptTestsReached(["apps/web/src/a.ts"], scripts, { "tooling/where/where.test.mjs": ["apps/web/src/a.ts"] }).files,
  ["tooling/where/where.test.mjs"],
)

same(
  "a script test named .ci.test.mjs is left to ci, so a slow scratch run never lengthens the gate",
  scriptTestsReached(["tooling/judge/judge-sheet.mjs"], scripts, {
    "tooling/judge/judge-scratch.ci.test.mjs": ["tooling/judge/judge-sheet.mjs"],
  }).files.includes("tooling/judge/judge-scratch.ci.test.mjs"),
  false,
)

console.log("reached-script-tests tests passed")
