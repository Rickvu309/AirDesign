import { spawnSync } from "node:child_process"
import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { parse } from "yaml"
import { same } from "../shared/same.mjs"
import { pullRequestSeconds } from "../vitest/check-mutation.mjs"

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..")
const workflowFile = path.join(root, ".github/workflows/ci.yml")

const workflow = parse(fs.readFileSync(workflowFile, "utf8"))
const mutation = workflow.jobs.check.steps.find((step) =>
  (step.run ?? "").includes("tooling/vitest/check-mutation.mjs"),
)
const command = "node tooling/vitest/check-mutation.mjs --changed-from HEAD^1"
same("the mutation step runs the mutation check once", mutation.run.split(command).length, 2)

const exitOf = (code) =>
  spawnSync("bash", ["-e", "-c", mutation.run.replace(/timeout [^\n|]*check-mutation\.mjs[^\n|]*/, `(exit ${code})`)], {
    encoding: "utf8",
  }).status

const [, limit] = /timeout --kill-after=\d+s (\d+)m node tooling\/vitest\/check-mutation\.mjs/.exec(mutation.run) ?? []
same(
  "the mutation step's limit leaves a minute past the budget the check stops itself at, so it reports what it planted",
  Number(limit) * 60 - pullRequestSeconds >= 60,
  true,
)
same("a mutation run that finished passes its step", exitOf(0), 0)
same("a mutation run that crashed fails its step", exitOf(1), 1)
same("a mutation run that hit its time limit fails, so it never passes unread", [exitOf(124), exitOf(137)], [1, 1])

const fixturePath = path.join(root, "tooling/land/land-fixtures/job-mutation-dry-run-timeout.log")
const printing = (file, code) =>
  spawnSync(
    "bash",
    [
      "-e",
      "-c",
      mutation.run.replace(
        /timeout [^\n|]*check-mutation\.mjs[^\n|]*/,
        `(cat ${JSON.stringify(file)}; exit ${code}) > "$log" 2>&1`,
      ),
    ],
    { encoding: "utf8" },
  )
const timedOut = printing(fixturePath, 1)
same("a first run of the tests that hit Stryker's time limit fails, so it never passes unread", timedOut.status, 1)
same(
  "a first run that hit its time limit still prints what it found",
  timedOut.stdout.includes("Initial test run timed out!"),
  true,
)
const crashLog = path.join(root, "tooling/land/land-fixtures/job-mutation-test-runner-crashed.log")
same("a first run whose test runner crashed fails its step", printing(crashLog, 1).status, 1)
