import { readPull, requiredState } from "../../../../tooling/land-pull/land-pull.mjs"
import { failedJobsArgs, findPull, repositoryOf } from "../../../../tooling/where/remote.mjs"
import { ghRunner } from "../../../../tooling/where/where.mjs"

const firstLine = (text) => String(text).trim().split("\n")[0]
const short = (sha) => sha.slice(0, 8)

const reader = (gh) => (args) => {
  const answer = gh(args)
  if (answer.status !== 0)
    throw new Error(firstLine(`${answer.stderr}${answer.stdout}`) || `gh exited ${answer.status}`)
  return answer.stdout
}

export const ciWorkflowArgs = (repository) => ["api", `repos/${repository}/actions/workflows/ci.yml`, "--jq", ".id"]

const fromCi = (pull, workflow) => {
  const keep = (names) => names.filter((name) => pull.origins[name]?.workflow === workflow)
  const required = {
    passed: keep(pull.required.passed),
    running: keep(pull.required.running),
    failed: keep(pull.required.failed),
  }
  const names = [...required.passed, ...required.running, ...required.failed]
  const runs = [...new Set(names.map((name) => pull.origins[name]?.run).filter(Boolean))]
  const started = [
    ...new Set(
      Object.values(pull.origins)
        .filter((origin) => origin.workflow === workflow)
        .map((origin) => origin.run),
    ),
  ]
  return { required, runs, started }
}

const failedJobs = (gh, repository, runs) =>
  runs.flatMap((id) => {
    const answer = gh(failedJobsArgs(repository, { id }))
    if (answer.status !== 0) return []
    try {
      return JSON.parse(answer.stdout || "[]").map((job) => job.name)
    } catch {
      return []
    }
  })

const notRun = (evidence, rerun) => ({ status: "NOT RUN", evidence, rerun })

export async function ciResult(ctx, { reach, gh = ghRunner(20000) }) {
  const head = ctx.git(["rev-parse", "HEAD"])
  const push = "push, then pnpm where --wait"
  const why = `${reach} are too many to run here in time, so CI judges them`
  try {
    const branch = ctx.git(["rev-parse", "--abbrev-ref", "HEAD"])
    if (branch === "HEAD")
      return notRun(`HEAD ${short(head)} is on no branch; ${why}: switch to a branch, then ${push}`, push)
    const repository = repositoryOf(ctx.git(["remote", "get-url", "origin"]))
    if (repository === undefined) return notRun(`origin is not a GitHub repository; ${why}`, push)
    const pull = findPull({ gh, repository, branch })
    if (pull === undefined) return notRun(`${branch} has no pull request; ${why}: ${push}`, push)
    if (pull.head !== head)
      return notRun(
        `HEAD ${short(head)} is not pushed: pull request ${String(pull.number)} is at ${short(pull.head)}; ${why}: ${push}`,
        push,
      )
    const read = reader(gh)
    const state = readPull({ read, repository, number: pull.number })
    if (state.head !== head)
      return notRun(
        `pull request ${String(pull.number)} moved to ${short(state.head)} while prove read it: ${push}`,
        push,
      )
    if (state.state !== "OPEN")
      return notRun(
        `pull request ${String(pull.number)} is ${state.state.toLowerCase()}, so its CI no longer judges ${short(head)}; ${why}: reopen it or open one, then pnpm where --wait`,
        `gh pr reopen ${String(pull.number)}`,
      )
    const workflow = Number(read(ciWorkflowArgs(repository)).trim())
    const ci = fromCi(state, workflow)
    const run = ci.runs.length === 0 ? "no CI run" : `CI run ${ci.runs.join(", ")}`
    const on = `${run} on ${short(head)}`
    const verdict = requiredState(ci)
    if (verdict === "none")
      return notRun(
        ci.started.length > 0
          ? `CI run ${ci.started.join(", ")} on ${short(head)} has not finished: pnpm where --wait`
          : `no CI run has started on ${short(head)} yet: pnpm where --wait`,
        "pnpm where --wait",
      )
    if (verdict === "running")
      return notRun(
        `${on} has not finished (${ci.required.running.join(", ")}): pnpm where --wait`,
        "pnpm where --wait",
      )
    if (verdict === "failed") {
      const jobs = failedJobs(gh, repository, ci.runs)
      return {
        status: "FAIL",
        evidence: `${on} failed in ${jobs.length > 0 ? jobs.join(", ") : `required ${ci.required.failed.join(", ")}`}; a test already red on the base does not excuse it, since CI must be green; pnpm where shows why`,
        rerun: "pnpm where",
      }
    }
    return { status: "PASS", evidence: `${on}: required ${ci.required.passed.join(", ")} passed for ${reach}` }
  } catch (error) {
    return notRun(`CI could not be read: ${firstLine(error.message ?? error)}`, "pnpm where")
  }
}
