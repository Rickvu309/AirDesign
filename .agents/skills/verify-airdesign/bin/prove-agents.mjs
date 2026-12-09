import { execFileSync, spawn } from "node:child_process"
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { tail } from "./prove-readers.mjs"
import { sharedTree } from "./views-trees.mjs"

const kit = fileURLToPath(new URL("../agents/", import.meta.url))
const recorder = "tests/probes/record-probes.ts"
const recorderSource = fileURLToPath(new URL(`../../../../${recorder}`, import.meta.url))
const skillFolder = ".agents/skills/verify-airdesign"
export const firstCallLimit = 1000

const exec = (args, cwd, env) =>
  new Promise((resolve) => {
    const child = spawn(process.execPath, args, { cwd, env: { ...process.env, ...env, FORCE_COLOR: "0" } })
    let output = ""
    child.stdout.on("data", (chunk) => (output += chunk))
    child.stderr.on("data", (chunk) => (output += chunk))
    child.on("error", (error) => resolve({ status: 127, output: error.message }))
    child.on("close", (status) => resolve({ status: status ?? 1, output }))
  })

export const readCap = (text) => Number(/airdesign_read_skill:\s*([\d_]+)/.exec(text)?.[1]?.replaceAll("_", "") ?? 0)
export const readFirstCall = (output) => {
  const tokens = /first call: (\d+)\/\d+ tokens/.exec(output)?.[1]
  return tokens === undefined ? undefined : Number(tokens)
}

export async function recordSide(dir, file, { carried }) {
  const own = path.join(dir, skillFolder, `agents-${String(process.pid)}`)
  const folder = carried ? own : path.join(dir, skillFolder, "agents")
  const probe = carried ? recorder.replace(/\.ts$/, `-${String(process.pid)}.ts`) : recorder
  if (carried) {
    cpSync(kit, own, { recursive: true })
    cpSync(recorderSource, path.join(dir, probe))
  }
  try {
    const ran = await exec(
      [
        "node_modules/vitest/vitest.mjs",
        "run",
        "--config",
        path.join(folder, "vitest.config.mjs"),
        probe,
        "packages/mcp/src/first-call-tokens.test.ts",
      ],
      dir,
      { RECORD_OUT: file, RECORDER: probe, PROBES_FILE: path.join(kit, "probes.json") },
    )
    if (!existsSync(file))
      return { error: `the recorder wrote nothing, exit ${String(ran.status)}: ${tail(ran.output)}` }
    const capSource = path.join(dir, "packages/mcp/src/answer-bytes.test.ts")
    return {
      answers: readFileSync(file, "utf8")
        .trim()
        .split("\n")
        .map((line) => JSON.parse(line)),
      guideBytes: JSON.parse(readFileSync(`${file}.budgets.json`, "utf8")).guideBytes,
      firstCall: readFirstCall(ran.output),
      cap: existsSync(capSource) ? readCap(readFileSync(capSource, "utf8")) : 0,
    }
  } finally {
    if (carried) {
      rmSync(own, { recursive: true, force: true })
      rmSync(path.join(dir, probe), { force: true })
    }
  }
}

const short = (value) => {
  const text = JSON.stringify(value) ?? "undefined"
  return text.length > 60 ? `${text.slice(0, 57)}...` : text
}

const isObject = (value) => typeof value === "object" && value !== null && !Array.isArray(value)

const codesOf = (list) =>
  list.every((each) => isObject(each) && typeof each.code === "string") ? list.map((each) => each.code) : undefined

export function changes(a, b, at, out = []) {
  if (out.length >= 3 || JSON.stringify(a) === JSON.stringify(b)) return out
  if (Array.isArray(a) && Array.isArray(b)) {
    if (a.length === b.length)
      for (const [index, each] of a.entries()) changes(each, b[index], `${at}[${String(index)}]`, out)
    else {
      const [was, now] = [codesOf(a), codesOf(b)]
      const named = was && now ? `: ${now.filter((code) => !was.includes(code)).join(", ") || "fewer"}` : ""
      out.push(`${at} ${String(a.length)} -> ${String(b.length)} items${named}`)
    }
    return out
  }
  if (isObject(a) && isObject(b)) {
    for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) changes(a[key], b[key], `${at}.${key}`, out)
    return out
  }
  if (typeof a === "string" && typeof b === "string") {
    let from = 0
    while (a[from] === b[from]) from += 1
    const sizes =
      a.length === b.length ? "" : ` ${String(Buffer.byteLength(a))} -> ${String(Buffer.byteLength(b))} bytes,`
    out.push(
      `${at}${sizes} from character ${String(from)}: ${short(a.slice(from, from + 30))} -> ${short(b.slice(from, from + 30))}`,
    )
    return out
  }
  out.push(`${at} ${short(a)} -> ${short(b)}`)
  return out
}

export function whatDiffers(before, after) {
  const [left, right] = [JSON.parse(before), JSON.parse(after)]
  const [a, b] = [left.structuredContent ?? {}, right.structuredContent ?? {}]
  const said = []
  const pictures = (answer) => (answer.content ?? []).filter((each) => each.type === "image").length
  if (pictures(left) !== pictures(right)) said.push(`pictures ${String(pictures(left))} -> ${String(pictures(right))}`)
  for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) changes(a[key], b[key], key, said)
  return said.slice(0, 3).join("; ") || "the encoded answer differs"
}

export function diffAnswers(before, after) {
  const byKey = (list) => new Map(list.map((each) => [each.key, each]))
  const [left, right] = [byKey(before), byKey(after)]
  const differ = []
  let same = 0
  for (const [key, each] of right) {
    const was = left.get(key)
    if (was === undefined) continue
    if (was.answer === each.answer) same += 1
    else differ.push({ key, why: whatDiffers(was.answer, each.answer) })
  }
  return {
    same,
    differ,
    fresh: [...right.keys()].filter((key) => !left.has(key)),
    gone: [...left.keys()].filter((key) => !right.has(key)),
  }
}

export function grouped(differ) {
  const counts = new Map()
  for (const { why } of differ) {
    const shape = why
      .replace(/ \d+ -> \d+ bytes, from character \d+:/g, ":")
      .replace(/ from character \d+:/g, ":")
      .replace(/\[\d+\]/g, "[i]")
      .replace(/\b\d+ -> \d+\b/g, "N -> N")
    counts.set(shape, (counts.get(shape) ?? 0) + 1)
  }
  return [...counts].sort((a, b) => b[1] - a[1])
}

export function budgetRows(before, after) {
  const rows = [
    ["first call tokens", before.firstCall, after.firstCall, firstCallLimit],
    ["execute guide bytes", before.guideBytes?.execute, after.guideBytes?.execute, after.cap],
  ]
  const guides = [...new Set([...Object.keys(before.guideBytes ?? {}), ...Object.keys(after.guideBytes ?? {})])].sort()
  for (const name of guides.filter((each) => each !== "execute"))
    rows.push([`${name} guide bytes`, before.guideBytes?.[name], after.guideBytes?.[name], after.cap])
  return rows.map(([what, was, now, cap]) => ({ what, was, now, cap, over: now === undefined || now > cap }))
}

const shown = (value) => (value === undefined ? "none" : value.toLocaleString("en-US"))

export function agentsReport({ before, after, names }) {
  if (before.error || after.error)
    return {
      status: "FAIL",
      evidence: [before.error && `${names.before}: ${before.error}`, after.error && `${names.after}: ${after.error}`]
        .filter(Boolean)
        .join("; "),
      lines: [],
    }
  const diff = diffAnswers(before.answers, after.answers)
  const budgets = budgetRows(before, after)
  const over = budgets.filter((row) => row.over)
  const counts = `${String(after.answers.length)} probes: ${String(diff.same)} identical, ${String(diff.differ.length)} differ, ${String(diff.fresh.length)} new, ${String(diff.gone.length)} gone`
  const firstCall = budgets[0]
  const groups = grouped(diff.differ)
  const lines = [
    `# Agent answers, ${names.before} against ${names.after}`,
    "",
    counts,
    "",
    `| budget | ${names.before} | ${names.after} | cap |`,
    "| --- | --- | --- | --- |",
    ...budgets.map(
      (row) => `| ${row.what} | ${shown(row.was)} | ${shown(row.now)} | ${shown(row.cap)}${row.over ? " OVER" : ""} |`,
    ),
    "",
    "| probes | what differs, alike answers together |",
    "| --- | --- |",
    ...groups.slice(0, 12).map(([why, count]) => `| ${String(count)} | ${why} |`),
    ...(groups.length > 12
      ? [
          `| ${String(groups.slice(12).reduce((sum, [, count]) => sum + count, 0))} | ${String(groups.length - 12)} more kinds, in the table below |`,
        ]
      : []),
    "",
    "| probe | what differs | reason (the author fills this in) |",
    "| --- | --- | --- |",
    ...diff.differ.map((each) => `| \`${each.key.slice(0, 160)}\` | ${each.why} | |`),
    ...diff.fresh.map((key) => `| \`${key.slice(0, 160)}\` | new on head | |`),
    ...diff.gone.map((key) => `| \`${key.slice(0, 160)}\` | gone on head | |`),
  ]
  const said = `${counts}; first call ${shown(firstCall.was)} -> ${shown(firstCall.now)} tokens; execute guide ${shown(budgets[1].was)} -> ${shown(budgets[1].now)} bytes`
  if (over.length > 0)
    return {
      status: "FAIL",
      evidence: `${over.map((row) => `${row.what} ${shown(row.now)} over ${shown(row.cap)}`).join(", ")}; ${said}`,
      lines,
    }
  return { status: "PASS", evidence: said, lines }
}

export async function proveAgents({ repo, base, head, say = () => {}, record = recordSide, tree = sharedTree }) {
  const out = path.join(
    os.homedir(),
    "tmp",
    "verify-airdesign",
    `agents-${new Date().toISOString().replace(/[:.]/g, "-")}-${String(process.pid)}`,
  )
  mkdirSync(out, { recursive: true })
  const commit = (ref) =>
    execFileSync("git", ["-C", repo, "rev-parse", "--verify", `${ref}^{commit}`], { encoding: "utf8" }).trim()
  const side = async (key, ref) => {
    const at = Date.now()
    try {
      let dir = repo
      if (ref !== undefined) {
        const shared = await tree(repo, commit(ref))
        shared.release()
        dir = shared.dir
      }
      const done = await record(dir, path.join(out, `${key}.jsonl`), { carried: ref !== undefined })
      say(`agents: recorded ${key} in ${String(Math.round((Date.now() - at) / 1000))} s`)
      return done
    } catch (error) {
      return { error: String(error?.message ?? error).split("\n")[0] }
    }
  }
  const names = { before: `main ${commit(base).slice(0, 8)}`, after: `head ${commit(head ?? "HEAD").slice(0, 8)}` }
  const [before, after] = await Promise.all([side("before", base), side("after", head)])
  const report = agentsReport({ before, after, names })
  const file = path.join(out, "agents.md")
  writeFileSync(file, `${report.lines.join("\n")}\n`)
  return { ...report, evidence: `${report.evidence}; table ${file}`, file, out }
}
