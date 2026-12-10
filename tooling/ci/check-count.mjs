import fs from "node:fs"
import path from "node:path"
import { parse } from "yaml"
import { decide } from "../test-selection/change-map.mjs"

export const checkLimit = 20

const checkMatrix = "${{ fromJSON(needs.changes.outputs.check) }}"

const readWorkflow = (root, file) => parse(fs.readFileSync(path.join(root, file), "utf8"))

const showsOnPullRequests = (on) => {
  if (on === null || typeof on !== "object") return false
  return ["pull_request", "pull_request_target"].some(
    (event) => event in on && !(on[event]?.types?.length === 1 && on[event].types[0] === "closed"),
  )
}

const everyCheckJob = (root, workflow) => {
  const map = workflow.jobs.changes.steps.find((step) => step.id === "map")
  const jobs = fs.readFileSync(path.join(root, map.with["check-jobs-file"]), "utf8")
  const line = decide(["--full", "--jobs", jobs], root).lines.find((each) => each.startsWith("check="))
  return JSON.parse(line.slice("check=".length)).length
}

const widest = (value) => {
  if (Array.isArray(value)) return value.length
  const lists = [...String(value).matchAll(/'(\[[^']*\])'/g)].map((match) => JSON.parse(match[1]).length)
  if (lists.length === 0) throw new Error(`the matrix ${value} cannot be counted; give it a literal list`)
  return Math.max(...lists)
}

const rowsOf = (root, workflow, job) => {
  if (job.uses?.startsWith("./")) {
    const called = readWorkflow(root, job.uses.slice(2))
    return Object.values(called.jobs).reduce((sum, each) => sum + rowsOf(root, called, each), 0)
  }
  const matrix = job.strategy?.matrix
  if (matrix === undefined) return 1
  if (matrix.include === checkMatrix) return everyCheckJob(root, workflow)
  return Object.entries(matrix)
    .filter(([key]) => key !== "include" && key !== "exclude")
    .reduce((product, [, value]) => product * widest(value), 1)
}

export const pullRequestChecks = (root) =>
  fs
    .readdirSync(path.join(root, ".github/workflows"))
    .filter((file) => file.endsWith(".yml"))
    .sort()
    .map((file) => {
      const workflow = readWorkflow(root, `.github/workflows/${file}`)
      if (!showsOnPullRequests(workflow.on)) return { file, rows: 0 }
      return {
        file,
        rows: Object.values(workflow.jobs).reduce((sum, job) => sum + rowsOf(root, workflow, job), 0),
      }
    })
    .filter(({ rows }) => rows > 0)

export const countVerdict = (counted) => {
  const total = counted.reduce((sum, { rows }) => sum + rows, 0)
  if (total <= checkLimit) return { total }
  return {
    total,
    fault: `A pull request shows ${total} checks (${counted.map(({ file, rows }) => `${file} ${rows}`).join(", ")}), over the limit of ${checkLimit}. Fold the new work into an existing job as a step of its own name instead of adding a job, shard or workflow.`,
  }
}
