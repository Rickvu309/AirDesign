import { execFileSync } from "node:child_process"
import path from "node:path"
import { baseTree, installIn } from "./proof.mjs"
import { lastJson, tail } from "./prove-readers.mjs"

const here = ".agents/skills/verify-airdesign/bin"
const shownLimit = 6

export function editTrees(ctx) {
  ctx.ran.trees ??= Promise.resolve().then(() => {
    const root = path.join(ctx.scratch, "trees")
    const trees = { main: baseTree(ctx.repo, ctx.base, [], root), head: baseTree(ctx.repo, ctx.head, [], root) }
    ctx.cleanups.push(() => {
      for (const dir of new Set(Object.values(trees)))
        try {
          execFileSync("git", ["worktree", "remove", "--force", dir], { cwd: ctx.repo, stdio: "ignore" })
        } catch {}
    })
    installIn(trees.main)
    installIn(trees.head)
    return trees
  })
  return ctx.ran.trees
}

export const answerOf = (ran) => {
  try {
    return lastJson(ran.output)
  } catch {
    return undefined
  }
}

const notRun = (ran, what) => ({
  status: "NOT RUN",
  evidence: `${what} printed no answer, exit ${String(ran.status)}: ${tail(ran.output) || "no output"}`,
})

const scenarioFlag = (ctx) => (ctx.scenario === undefined ? [] : ["--scenario", ctx.scenario])

export function readPairings(answer, again) {
  if (answer?.error !== undefined) return { status: "NOT RUN", evidence: answer.error }
  const lines = answer.failed
    .slice(0, shownLimit)
    .map((each) => `  ${each.scenario} | ${each.pairing}: ${each.fault}\n    steps: ${(each.log ?? []).join("; ")}`)
  const more = answer.failed.length > shownLimit ? [`  and ${String(answer.failed.length - shownLimit)} more`] : []
  const notes = answer.notes.map((note) => `  ${note}`)
  const refused = answer.expected ?? []
  const expected =
    refused.length === 0
      ? []
      : [
          `  expected: ${String(refused.length)} runs where main's code refuses what its scenario stores or the edit head fixes, or detaches a block head keeps`,
          ...[...new Set(refused.map((each) => `    ${each.scenario} | ${each.pairing}: ${each.fault}`))].slice(
            0,
            shownLimit,
          ),
        ]
  const counted = `${String(answer.scenarios)} scenarios in ${String(answer.runs)} runs`
  if (answer.failed.length === 0)
    return {
      status: "PASS",
      evidence: [
        `${counted}: every pairing ends equal, nothing lost, stored twice or waiting`,
        ...expected,
        ...notes,
      ].join("\n"),
    }
  const first = answer.failed[0]
  return {
    status: "FAIL",
    evidence: [`${String(answer.failed.length)} failures in ${counted}`, ...lines, ...more, ...expected, ...notes].join(
      "\n",
    ),
    rerun: again(first.scenario),
  }
}

const quoted = (text) => `'${text.replaceAll("'", "'\\''")}'`

const rerunOf = (ctx, only) => (scenario) =>
  `pnpm prove --set EDITS --only ${only} --scenario ${quoted(scenario)}${ctx.flagsAgain ?? ""}`

export async function pairingsBox(ctx) {
  const trees = await editTrees(ctx)
  const ran = await ctx.exec([
    "node",
    [`${here}/edit-pairings.mjs`, "--main", trees.main, "--head", trees.head, ...scenarioFlag(ctx)],
  ])
  const answer = answerOf(ran)
  return answer === undefined ? notRun(ran, "the pairings") : readPairings(answer, rerunOf(ctx, "pairings"))
}

const kb = (bytes) => `${(bytes / 1000).toFixed(0)} KB`

const grows = /^Grows on purpose: (.+?): (.+)$/

export const growthExcuses = (messages) =>
  messages
    .split("\n")
    .map((line) => grows.exec(line.trim()))
    .filter((found) => found !== null)
    .map(([, scenario, why]) => ({ scenario, why }))

const onlyGrew = (row) => row.faults.every((fault) => fault.includes(" grew "))

const atLayers = (row) => `${row.scenario} at ${row.layers.toLocaleString("en-US")} layers`

export function readSize(answer, again, excuses = []) {
  if (answer?.error !== undefined) return { status: "NOT RUN", evidence: answer.error }
  if (answer?.rows === undefined || answer.rows.length === 0)
    return { status: "NOT RUN", evidence: "the size run printed no rows" }
  const excuseOf = (row) => (onlyGrew(row) ? excuses.find((each) => each.scenario === row.scenario) : undefined)
  const faulty = answer.rows.filter((row) => row.faults.length > 0)
  const failed = faulty.filter((row) => excuseOf(row) === undefined)
  const excused = faulty
    .filter((row) => excuseOf(row) !== undefined)
    .map((row) => `  grows on purpose: ${atLayers(row)}: ${row.faults.join("; ")}\n    why: ${excuseOf(row).why}`)
  const largest = answer.rows.reduce((top, row) => (row.head.largest > top.head.largest ? row : top), answer.rows[0])
  const summary = `${String(answer.rows.length)} scenario sizes; largest request ${kb(largest.head.largest)} on head (${kb(largest.main.largest)} on main), ${atLayers(largest)}`
  if (failed.length === 0) return { status: "PASS", evidence: [summary, ...excused].join("\n") }
  const lines = failed
    .slice(0, shownLimit)
    .map(
      (row) =>
        `  ${atLayers(row)}: ${row.faults.join("; ")}\n    main ${String(row.main.writes)} writes ${kb(row.main.bytes)} ${String(row.main.ms)} ms, head ${String(row.head.writes)} writes ${kb(row.head.bytes)} ${String(row.head.ms)} ms\n    steps: ${row.log.join("; ")}`,
    )
  const way = onlyGrew(failed[0])
    ? [
        `  growth that is the change itself passes with the line "Grows on purpose: ${failed[0].scenario}: <why>" in a commit message`,
      ]
    : []
  return {
    status: "FAIL",
    evidence: [`${String(failed.length)} of ${summary}`, ...lines, ...way, ...excused].join("\n"),
    rerun: again(failed[0].scenario),
  }
}

export async function sizeBox(ctx) {
  const trees = await editTrees(ctx)
  const ran = await ctx.exec([
    "node",
    [`${here}/edit-size.mjs`, "--main", trees.main, "--head", trees.head, ...scenarioFlag(ctx)],
  ])
  const answer = answerOf(ran)
  const excuses = growthExcuses(ctx.git(["log", "--format=%B", `${ctx.base}..${ctx.head}`]))
  return answer === undefined ? notRun(ran, "the size run") : readSize(answer, rerunOf(ctx, "size"), excuses)
}
