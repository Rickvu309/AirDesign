import { spawnSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { parse } from "yaml"
import { same } from "../shared/same.mjs"

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..")
const workflow = (name) => parse(fs.readFileSync(path.join(root, ".github/workflows", name), "utf8"))
const score = workflow("mutation-score.yml")
const steps = score.jobs["mutation-score"].steps

same(
  "the mutation score runs only on a push to main",
  [Object.keys(score.on), score.on.push.branches],
  [["push"], ["main"]],
)

const waitsOn = (name) => workflow(name).on.workflow_run?.workflows ?? []
same(
  "deploy waits on ci alone, the production journey on deploy alone, and neither on the mutation score",
  [waitsOn("deploy.yml"), waitsOn("production-journey.yml")],
  [["ci"], ["deploy"]],
)
same(
  "the red-main bot and the failure report read ci alone, so a fallen score is never reverted",
  [waitsOn("red-main-revert.yml"), waitsOn("ci-failure-report.yml")],
  [["ci"], ["ci"]],
)
same(
  "ci neither runs nor names the mutation score, so deploy cannot wait on it through ci",
  fs.readFileSync(path.join(root, ".github/workflows/ci.yml"), "utf8").includes("mutation-score"),
  false,
)
same(
  "the red-main bot's code never names the mutation score",
  fs
    .readdirSync(path.join(root, "tooling/red-main"))
    .filter((file) => file.endsWith(".mjs") && !file.endsWith(".test.mjs"))
    .filter((file) => fs.readFileSync(path.join(root, "tooling/red-main", file), "utf8").includes("mutation-score")),
  [],
)

const scoring = steps.find((step) => (step.run ?? "").includes("check-mutation.mjs --ratchet"))
const alarm = steps.find((step) => (step.run ?? "").includes("red-main.sh"))
same(
  "a fallen score opens or comments on its own issue, with the report the ratchet wrote",
  [alarm?.if, alarm?.env?.RED_TITLE, alarm?.env?.REPORT, score.permissions.issues],
  ["failure()", "mutation score fell", scoring.env.MUTATION_SCORE_REPORT, "write"],
)

const folder = fs.mkdtempSync(path.join(os.tmpdir(), "mutation-score-"))
try {
  fs.writeFileSync(
    path.join(folder, "gh"),
    '#!/bin/bash\necho "gh $*" >> "$LOG"\nif [ "$1 $2" = "issue list" ]; then echo ""; else cat >> "$LOG"; fi\n',
    { mode: 0o755 },
  )
  const report = path.join(folder, "mutation-score.md")
  const log = path.join(folder, "log")
  fs.writeFileSync(
    report,
    "packages/doom/src/model/color.ts: score 80% is below its record of 91.6%\nsurvived packages/doom/src/model/color.ts:20  share <= 0.03928 -> false\n",
  )
  const ran = spawnSync("bash", ["-e", "-c", alarm.run], {
    cwd: root,
    encoding: "utf8",
    env: {
      PATH: `${folder}:${process.env.PATH}`,
      LOG: log,
      REPORT: report,
      RED_TITLE: alarm.env.RED_TITLE,
      GITHUB_SHA: "abcdef1234",
      GITHUB_SERVER_URL: "https://github.com",
      GITHUB_REPOSITORY: "Rickvu309/AirDesign",
      GITHUB_RUN_ID: "9",
    },
  })
  same(
    "the issue names the file, its record, its new score and each survivor, and links the run",
    [ran.status, fs.readFileSync(log, "utf8").split("\n").slice(1).join("\n")],
    [
      0,
      "gh issue create --repo Rickvu309/AirDesign --title mutation score fell --body-file -\npackages/doom/src/model/color.ts: score 80% is below its record of 91.6%\nsurvived packages/doom/src/model/color.ts:20  share <= 0.03928 -> false\nhttps://github.com/Rickvu309/AirDesign/actions/runs/9",
    ],
  )
} finally {
  fs.rmSync(folder, { recursive: true, force: true })
}
