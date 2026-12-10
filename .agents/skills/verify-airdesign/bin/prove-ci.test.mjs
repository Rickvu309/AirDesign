import { spawnSync } from "node:child_process"
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterEach, describe, expect, it } from "vitest"
import { ciResult } from "./prove-ci.mjs"
import { batchCommand, estimateSeconds, idleNodeFiles, reachedTests } from "./prove-reached.mjs"
import { nextCommand } from "./prove-sets.mjs"

const repository = "Owner/AirDesign"
const head = "c".repeat(40)
const parent = "p".repeat(40)
const ciWorkflow = 409934807
const barWorkflow = 414945178
const reach = "300 reached files"

const check = (
  name,
  state,
  { run = 500, id = 1, workflow = name === "bar" ? barWorkflow : ciWorkflow, conclusion } = {},
) => ({
  __typename: "CheckRun",
  databaseId: id,
  name,
  conclusion: state === "running" ? null : (conclusion ?? (state === "passed" ? "SUCCESS" : "FAILURE")),
  status: state === "running" ? "IN_PROGRESS" : "COMPLETED",
  isRequired: name === "ci" || name === "bar",
  checkSuite: { workflowRun: { databaseId: run, workflow: { databaseId: workflow } } },
})

const graphql = (contexts, pullHead = head, state = "OPEN") =>
  JSON.stringify({
    data: {
      repository: {
        pullRequest: {
          state,
          merged: false,
          baseRefName: "main",
          headRefOid: pullHead,
          mergeable: "MERGEABLE",
          mergeStateStatus: "CLEAN",
          autoMergeRequest: null,
          commits: { nodes: [{ commit: { statusCheckRollup: { state: "SUCCESS", contexts: { nodes: contexts } } } }] },
        },
        ref: { refUpdateRule: { requiredStatusCheckContexts: ["ci", "bar"] } },
      },
    },
  })

const ok = (stdout) => ({ status: 0, stdout, stderr: "" })

const github = ({ pulls, contexts = [], pullHead = head, jobs = [], fail, state } = {}) => {
  const asked = []
  const gh = (args) => {
    asked.push(args.join(" "))
    if (fail !== undefined) return { status: 1, stdout: "", stderr: fail }
    const listed = pulls ?? [
      {
        number: 41,
        url: `https://github.com/${repository}/pull/41`,
        title: "Move a file",
        state: "OPEN",
        headRefOid: pullHead,
        headRefName: "move",
        createdAt: "2026-12-07T02:00:00Z",
        closedAt: null,
        mergeable: "MERGEABLE",
        isCrossRepository: false,
      },
    ]
    if (args[0] === "api" && args[1]?.includes("/pulls?head=")) return ok(JSON.stringify(listed))
    if (args[0] === "pr" && args[1] === "view")
      return ok(JSON.stringify(listed.find((pull) => String(pull.number) === args[2])))
    if (args[1] === "graphql") return ok(graphql(contexts, pullHead, state))
    if (args[1] === `repos/${repository}/actions/workflows/ci.yml`) return ok(`${String(ciWorkflow)}\n`)
    if (args[1]?.includes("/jobs?per_page=100")) return ok(JSON.stringify(jobs))
    return { status: 1, stdout: "", stderr: `unexpected gh ${args.join(" ")}` }
  }
  return { gh, asked }
}

const git =
  ({ branch = "move" } = {}) =>
  (args) => {
    if (args.join(" ") === "rev-parse HEAD") return head
    if (args.join(" ") === "rev-parse --abbrev-ref HEAD") return branch
    if (args.join(" ") === "remote get-url origin") return `git@github.com:${repository}.git`
    throw new Error(`unexpected git ${args.join(" ")}`)
  }

const judge = (options, ctx = {}) => ciResult({ git: git(ctx), ...ctx }, { reach, gh: github(options).gh })

describe("the Tests box judged by CI", () => {
  it("passes on green required checks of this exact commit and names the run and the commit", async () => {
    const result = await judge({ contexts: [check("ci", "passed", { run: 777 }), check("bar", "passed")] })
    expect(result).toEqual({
      status: "PASS",
      evidence: `CI run 777 on ${head.slice(0, 8)}: required ci passed for ${reach}`,
    })
  })

  it("judges only the checks of ci.yml, not the pull request's body check", async () => {
    const bar = check("bar", "failed", { run: 501, workflow: barWorkflow })
    expect((await judge({ contexts: [check("ci", "passed"), bar] })).status).toBe("PASS")
  })

  it("is not run when the pull request's head is another commit, such as the parent of a new local commit", async () => {
    const result = await judge({ contexts: [check("ci", "passed")], pullHead: parent })
    expect(result.status).toBe("NOT RUN")
    expect(result.evidence).toContain(`HEAD ${head.slice(0, 8)} is not pushed`)
    expect(result.rerun).toBe("push, then pnpm where --wait")
  })

  it("is not run when the pull request at this exact commit is closed or merged", async () => {
    for (const state of ["CLOSED", "MERGED"]) {
      const result = await judge({ contexts: [check("ci", "passed"), check("bar", "passed")], state })
      expect(result).toMatchObject({ status: "NOT RUN", rerun: "gh pr reopen 41" })
      expect(result.evidence).toContain(`is ${state.toLowerCase()}`)
    }
  })

  it("is not run when the branch has no pull request yet", async () => {
    const result = await judge({ pulls: [] })
    expect(result).toMatchObject({ status: "NOT RUN", rerun: "push, then pnpm where --wait" })
  })

  it("is not run while the required check runs or has not reported", async () => {
    const running = await judge({ contexts: [check("ci", "running", { run: 778 })] })
    expect(running).toMatchObject({ status: "NOT RUN", rerun: "pnpm where --wait" })
    expect(running.evidence).toContain("CI run 778")
    expect((await judge({ contexts: [] })).status).toBe("NOT RUN")
    const started = await judge({ contexts: [check("check (source)", "running", { run: 780 })] })
    expect(started).toMatchObject({ status: "NOT RUN", rerun: "pnpm where --wait" })
    expect(started.evidence).toBe(`CI run 780 on ${head.slice(0, 8)} has not finished: pnpm where --wait`)
    expect((await judge({ contexts: [check("bar", "passed")] })).status).toBe("NOT RUN")
  })

  it("fails on a red run, names the failed job, and allows no test red on the base", async () => {
    const result = await judge({
      contexts: [check("ci", "failed", { run: 779 })],
      jobs: [{ id: 1, name: "check (source)" }],
    })
    expect(result.status).toBe("FAIL")
    expect(result.evidence).toContain("CI run 779")
    expect(result.evidence).toContain("failed in check (source)")
    expect(result.evidence).toContain("does not excuse it, since CI must be green")
    expect(result.rerun).toBe("pnpm where")
  })

  it("never passes a cancelled, timed out or skipped-in-ci run", async () => {
    for (const conclusion of ["CANCELLED", "TIMED_OUT", "STARTUP_FAILURE"])
      expect((await judge({ contexts: [check("ci", "failed", { conclusion })] })).status).toBe("FAIL")
  })

  it("counts the fresh run land took the way land counts it", async () => {
    const first = check("ci", "failed", { run: 500, id: 1 })
    const fresh = check("ci", "passed", { run: 600, id: 2 })
    expect(await judge({ contexts: [first, fresh] })).toMatchObject({ status: "PASS" })
    expect((await judge({ contexts: [first, fresh] })).evidence).toContain("CI run 600")
    const freshRunning = check("ci", "running", { run: 600, id: 2 })
    expect((await judge({ contexts: [first, freshRunning] })).status).toBe("NOT RUN")
  })

  it("is not run on a detached HEAD", async () => {
    expect((await judge({}, { branch: "HEAD" })).status).toBe("NOT RUN")
  })

  it("is not run, with the reason, when GitHub answers with an error", async () => {
    for (const fail of ["error connecting to api.github.com", "gh auth login", "HTTP 502: Bad Gateway"]) {
      const result = await judge({ fail })
      expect(result.status).toBe("NOT RUN")
      expect(result.evidence).toMatch(/^CI could not be read: /)
    }
  })
})

describe("a gh that fails on PATH", () => {
  const saved = process.env.PATH
  let folder
  afterEach(() => {
    process.env.PATH = saved
    if (folder) rmSync(folder, { recursive: true, force: true })
  })

  it("is not run and throws nothing", async () => {
    folder = mkdtempSync(path.join(os.tmpdir(), "prove-gh-"))
    writeFileSync(path.join(folder, "gh"), "#!/bin/sh\necho 'error connecting to api.github.com' >&2\nexit 1\n")
    chmodSync(path.join(folder, "gh"), 0o755)
    process.env.PATH = `${folder}:${saved}`
    const result = await ciResult({ git: git() }, { reach })
    expect(result.status).toBe("NOT RUN")
    expect(result.evidence).toContain("api.github.com")
  })
})

describe("choosing between a local run and CI", () => {
  const passing = { status: 0, output: " Tests  3 passed (3)\n" }
  const files = (count) => Array.from({ length: count }, (_, at) => `a${String(at)}.test.ts`)
  const found = (unit) => async () => ({ unit, tool: [], other: [], readers: [] })
  const ask = () => {
    const asked = []
    return { asked, ci: async (_ctx, { reach: said }) => (asked.push(said), { status: "PASS", evidence: said }) }
  }

  it("runs a narrow change here", async () => {
    const ran = []
    const { asked, ci } = ask()
    const ctx = { base: "abc", scratch: os.tmpdir(), exec: async () => (ran.push(1), passing) }
    const result = await reachedTests(ctx, { find: found(files(4)), seconds: async () => ({}), ci })
    expect(result).toMatchObject({ status: "PASS", evidence: "ran 4 reached files here, in batches of 6, all passed" })
    expect(asked).toEqual([])
  })

  it("asks CI for a change that cannot finish inside the cap and starts no run", async () => {
    const { asked, ci } = ask()
    const ctx = { base: "abc", scratch: os.tmpdir(), exec: async () => expect.fail("ran a test locally") }
    await reachedTests(ctx, { find: found(files(200)), seconds: async () => ({}), ci })
    expect(asked).toEqual(["200 reached files (about 600 s here, over the 240 s cap)"])
  })

  it("runs here under the cap with --local", async () => {
    let now = 0
    const { asked, ci } = ask()
    const ctx = { base: "abc", local: true, scratch: os.tmpdir(), exec: async () => ((now += 200_000), passing) }
    const result = await reachedTests(ctx, {
      find: found(files(200)),
      seconds: async () => ({}),
      clock: () => now,
      ci,
    })
    expect(result.status).toBe("NOT RUN")
    expect(result.evidence).toContain("without --local, CI judges a change this wide")
    expect(asked).toEqual([])
  })

  it("estimates from the recorded seconds per file, and from the count when none is recorded", () => {
    expect(estimateSeconds({ unit: ["a", "b"], tool: [], seconds: { a: 100, b: 20 } })).toBe(62)
    expect(estimateSeconds({ unit: ["a", "b"], tool: ["t"], seconds: {} })).toBe(9)
  })
})

describe("a node --test file whose tests are all skipped", () => {
  it("counts as ran no test", () => {
    const folder = mkdtempSync(path.join(os.tmpdir(), "prove-node-"))
    try {
      writeFileSync(
        path.join(folder, "skipped.test.mjs"),
        'import { test } from "node:test"\ntest("x", { skip: true }, () => {})\n',
      )
      writeFileSync(path.join(folder, "empty.test.mjs"), "export {}\n")
      writeFileSync(path.join(folder, "real.test.mjs"), 'import { test } from "node:test"\ntest("x", () => {})\n')
      const files = ["skipped.test.mjs", "empty.test.mjs", "real.test.mjs"]
      const json = path.join(folder, "report.json")
      const [command, args] = batchCommand("tool", files, json)
      const ran = spawnSync(command, args, { cwd: folder, encoding: "utf8" })
      expect(ran.stdout).toContain("ℹ pass")
      expect(idleNodeFiles(JSON.parse(readFileSync(json, "utf8")), files, folder)).toEqual([
        "skipped.test.mjs",
        "empty.test.mjs",
      ])
    } finally {
      rmSync(folder, { recursive: true, force: true })
    }
  })
})

describe("the next command after an interrupt", () => {
  it("keeps --live, --base and --local", () => {
    const flags = { set: "MOVE", packs: ["doom", "render"], base: "abc123", live: true, local: true }
    const verdict = { verdict: "NOT PROVEN", boxes: [{ evidence: "interrupted by SIGINT" }] }
    expect(nextCommand(flags, verdict)).toBe("pnpm prove --set MOVE --packs doom,render --base abc123 --local --live")
  })
})
