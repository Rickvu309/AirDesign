import { execFileSync } from "node:child_process"
import { existsSync, readFileSync, realpathSync, rmSync } from "node:fs"
import path from "node:path"
import { pathToFileURL } from "node:url"
import { baseTree, installIn } from "./proof.mjs"
import { exitCode, plain, readVitest, tail } from "./prove-readers.mjs"

export const batchSize = 6
export const capSeconds = 240

const fromRepo = (repo, file) => import(pathToFileURL(path.join(repo, file)).href)

export const listCommand = (base) => ["pnpm", ["--silent", "exec", "ts-packwerk", "tests", "--base", base, "--strict"]]

export const batchCommand = (kind, files, json) =>
  kind === "unit"
    ? ["node", ["scripts/selected-unit-tests.mjs", "2", ...(json ? [`--json=${json}`] : []), ...files]]
    : ["node", ["--test", ...files]]

export const shown = ([command, args]) => [command, ...args].join(" ")

export const chunks = (files, size = batchSize) =>
  Array.from({ length: Math.ceil(files.length / size) }, (_, at) => files.slice(at * size, at * size + size))

export const readNodeTest = (ran) =>
  exitCode(ran, (output) => `node --test ${/ℹ pass (\d+)/.exec(plain(output))?.[1] ?? "0"} passed`, /ℹ pass [1-9]/)

export const failedIn = (output, files) => {
  const lines = plain(output)
    .split("\n")
    .filter((line) => /FAIL|✖/.test(line))
  const named = files.filter((file) => lines.some((line) => line.includes(file)))
  return named.length > 0 ? named : files
}

export const failedTests = (report, cwd) =>
  (report?.testResults ?? []).flatMap((result) => {
    const file = path.relative(realpathSync(cwd), realpathSync(result.name))
    const failed = (result.assertionResults ?? []).filter((each) => each.status === "failed")
    if (failed.length === 0) return result.status === "failed" ? [file] : []
    return failed.map((each) => `${file} > ${each.fullName}`)
  })

export const idleFiles = (report, cwd) =>
  (report?.testResults ?? [])
    .filter((result) => !(result.assertionResults ?? []).some((each) => each.status === "passed"))
    .map((result) => path.relative(realpathSync(cwd), realpathSync(result.name)))

const readReport = (file) => {
  if (!existsSync(file)) return undefined
  const report = JSON.parse(readFileSync(file, "utf8"))
  rmSync(file, { force: true })
  return report
}

const fileOf = (failure) => failure.split(" > ")[0]

export async function reachedFiles(ctx) {
  const [command, args] = listCommand(ctx.base)
  const listed = await ctx.exec([command, [...args, "--json"]])
  const json = listed.output.slice(listed.output.indexOf("{"))
  if (listed.status !== 0 || !json.startsWith("{")) return { error: `ts-packwerk tests: ${tail(listed.output)}` }
  const answer = JSON.parse(json)
  const changed = ctx
    .git(["diff", "--name-only", "--no-renames", `${ctx.base}...HEAD`])
    .split("\n")
    .filter(Boolean)
  const { changeMap, readChangeGraph } = await fromRepo(ctx.repo, "scripts/change-map.mjs")
  const { unitTestFiles } = await fromRepo(ctx.repo, "scripts/unit-test-files.mjs")
  const { toolingTests } = await fromRepo(ctx.repo, "scripts/tooling-tests.mjs")
  const unit = new Set(unitTestFiles(ctx.repo))
  const tool = new Set(toolingTests(ctx.repo))
  const listedTests = new Set(answer.tests)
  const readers = changeMap(changed, readChangeGraph(ctx.repo)).readers.filter(
    (file) => !listedTests.has(file) && (unit.has(file) || tool.has(file)),
  )
  const all = [...listedTests, ...readers].sort()
  return {
    unit: all.filter((file) => unit.has(file)),
    tool: all.filter((file) => tool.has(file)),
    other: all.filter((file) => !unit.has(file) && !tool.has(file)),
    readers,
  }
}

const runBatches = async (ctx, batches, cwd, { guess = true } = {}) => {
  const failed = []
  const empty = []
  const json = path.join(ctx.scratch, "batch.json")
  for (const [kind, files] of batches) {
    const ran = await ctx.exec(batchCommand(kind, files, kind === "unit" ? json : undefined), { cwd })
    const report = kind === "unit" ? readReport(json) : undefined
    const named = failedTests(report, cwd)
    const read = kind === "unit" ? readVitest(ran) : readNodeTest(ran)
    if (read.status === "FAIL") failed.push(...(named.length > 0 || !guess ? named : failedIn(ran.output, files)))
    else if (read.status === "NOT RUN") empty.push(...files)
    else empty.push(...idleFiles(report, cwd))
  }
  return { failed, empty }
}

const redOnBase = async (ctx, failed) => {
  const dir = baseTree(ctx.repo, ctx.base, [], path.join(ctx.scratch, "trees"))
  try {
    installIn(dir)
    const there = [...new Set(failed.map(fileOf))].filter((file) => existsSync(path.join(dir, file)))
    const kinds = ["unit", "tool"].flatMap((kind) =>
      chunks(there.filter((file) => ctx.kindOf(file) === kind)).map((files) => [kind, files]),
    )
    return (await runBatches(ctx, kinds, dir, { guess: false })).failed
  } finally {
    execFileSync("git", ["worktree", "remove", "--force", dir], { cwd: ctx.repo, stdio: "ignore" })
  }
}

export async function reachedTests(ctx, { cap = capSeconds, clock = Date.now, find = reachedFiles } = {}) {
  const found = await find(ctx)
  if (found.error !== undefined) return { status: "NOT RUN", evidence: found.error }
  const { unit, tool, other, readers } = found
  const total = unit.length + tool.length
  if (total + other.length === 0) return { status: "PASS", evidence: "no test file reaches the change" }
  const batches = [...chunks(unit).map((files) => ["unit", files]), ...chunks(tool).map((files) => ["tool", files])]
  const started = clock()
  let at = 0
  const failed = []
  const empty = []
  for (; at < batches.length && (clock() - started) / 1000 <= cap; at += 1) {
    const ran = await runBatches(ctx, [batches[at]], ctx.repo)
    failed.push(...ran.failed)
    empty.push(...ran.empty)
  }
  const left = batches.slice(at).flatMap(([, files]) => files)
  const plus = readers.length > 0 ? `, ${String(readers.length)} of them readers ts-packwerk does not list` : ""
  const reach = `${String(total)} reached files${plus}, in batches of ${String(batchSize)}`
  if (failed.length > 0) {
    const kindOf = (file) => (unit.includes(file) ? "unit" : "tool")
    const red = await redOnBase({ ...ctx, kindOf }, failed)
    const fresh = failed.filter((failure) => !red.includes(failure))
    const old = failed.filter((failure) => red.includes(failure))
    const already = old.length > 0 ? `; already red at ${ctx.base.slice(0, 8)}: ${old.join(", ")}` : ""
    if (fresh.length > 0)
      return {
        status: "FAIL",
        evidence: `failed ${fresh.join(", ")}${already}; ${reach}`,
        rerun: chunks([...new Set(fresh.map(fileOf))])
          .map((files) => shown(batchCommand(kindOf(files[0]), files)))
          .join("; "),
      }
    if (left.length === 0 && empty.length === 0 && other.length === 0)
      return { status: "PASS", evidence: `${reach}${already}, the rest passed` }
  }
  if (left.length > 0)
    return {
      status: "NOT RUN",
      evidence: `ran ${String(total - left.length)} of ${reach} before the ${String(cap)} s cap; ${String(left.length)} left`,
    }
  if (empty.length > 0) return { status: "NOT RUN", evidence: `no test passed in ${empty.join(", ")}` }
  if (other.length > 0)
    return {
      status: "NOT RUN",
      evidence: `${String(other.length)} reached files no local runner here takes, such as ${other[0]}; ${reach} passed`,
    }
  return { status: "PASS", evidence: `${reach}, all passed` }
}
