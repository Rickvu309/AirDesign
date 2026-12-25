import path from "node:path"
import { fileURLToPath } from "node:url"
import { checkLimit, countVerdict, pullRequestChecks } from "./check-count.mjs"

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..")

let failures = 0
const same = (name, actual, expected) => {
  if (JSON.stringify(actual) !== JSON.stringify(expected)) {
    failures++
    console.error(`FAIL ${name}\n${JSON.stringify(actual)}\n${JSON.stringify(expected)}`)
  }
}

const over = countVerdict([
  { file: "ci.yml", rows: checkLimit - 1 },
  { file: "extra.yml", rows: 2 },
])
same(`${checkLimit + 1} checks are over the limit`, over.total, checkLimit + 1)
same(
  "the fault names each workflow's rows and says to fold",
  over.fault,
  `A pull request shows ${checkLimit + 1} checks (ci.yml ${checkLimit - 1}, extra.yml 2), over the limit of ${checkLimit}. Fold the new work into an existing job as a step of its own name instead of adding a job, shard or workflow.`,
)
same(`${checkLimit} checks pass`, countVerdict([{ file: "ci.yml", rows: checkLimit }]), { total: checkLimit })

const verdict = countVerdict(pullRequestChecks(root))
if (verdict.fault !== undefined) {
  failures++
  console.error(`FAIL ${verdict.fault}`)
}
if (failures > 0) process.exit(1)
console.log(`check-count: a pull request shows ${verdict.total} checks, at most ${checkLimit}`)
