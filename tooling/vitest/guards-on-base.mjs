import { spawn } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { runner, succeeds } from "../land-pull/land-git.mjs"
import { replays } from "../test-selection/spec-replays.mjs"
import { unitTestFiles } from "../test-selection/unit-test-files.mjs"

const self = fileURLToPath(import.meta.url)
const root = path.resolve(path.dirname(self), "..", "..")

const testName = /\.(?:test|spec)\.[cm]?[jt]sx?$/
const scriptTest = /^(?:scripts|tooling\/[^/]+)\/[^/]+\.test\.mjs$/
const guardSide = [testName, /^tests\//, /^specs\//, /\/testing\//, /\/fixtures?\//, /\.(?:md|ya?ml|snap)$/]
const harness = [
  /^\.github\//,
  /(?:^|\/)package\.json$/,
  /^pnpm-lock\.yaml$/,
  /^pnpm-workspace\.yaml$/,
  /^vitest\.config\.mts$/,
  /^tooling\/vitest\//,
]
const stormFiles = /^(?:tests\/storm\/.+|tooling\/storm\/pr-seeds\.json)$/
const importLine = /^\s*(?:import\b.*|export\s*\{.*|\}\s*from\s*["'].*|[A-Za-z_$][\w$]*(?:\s+as\s+[\w$]+)?,?|)$/
const stormKey = "tests/storm"
const excuse = /^Not a guard: (\S+): (.+)$/
const expectation = /\b(?:expect|assert\w*|same)\s*\(|\.to[A-Z]\w*\s*\(|\.(?:rejects|resolves)\b/
export const defaultLimits = { vitest: 360, storm: 240, script: 120, total: 600 }

export const sideOf = (file) => {
  if (guardSide.some((pattern) => pattern.test(file))) return "guard"
  if (harness.some((pattern) => pattern.test(file))) return "harness"
  return "product"
}

export const nameStatus = (text) =>
  text
    .split("\n")
    .filter((row) => row !== "")
    .map((row) => {
      const [status, ...files] = row.split("\t")
      const kind = status[0] === "C" ? "A" : status[0]
      return { status: kind, from: kind === "A" ? files.at(-1) : files[0], file: files.at(-1) }
    })

const sameCode = (lines) =>
  lines
    .join("")
    .replace(/\s+/g, "")
    .replace(/;|,(?=[)\]}])/g, "")

export const touchedLines = (diff) => {
  const touched = new Map()
  let file
  let hunk
  const close = () => {
    if (file !== undefined && hunk !== undefined && hunk.counts && sameCode(hunk.added) !== sameCode(hunk.removed))
      touched.get(file).push(hunk.expects ? [hunk.start, hunk.end, true] : [hunk.start, hunk.end])
    hunk = undefined
  }
  for (const line of diff.split("\n")) {
    if (line.startsWith("--- a/") || line === "--- /dev/null") {
      close()
      continue
    }
    if (line.startsWith("+++ ")) {
      close()
      file = line === "+++ /dev/null" ? undefined : line.slice(6)
      if (file !== undefined && !touched.has(file)) touched.set(file, [])
      continue
    }
    const at = /^@@ -\d+(?:,\d+)? \+(\d+)(?:,(\d+))? @@/.exec(line)
    if (at !== undefined && at !== null) {
      close()
      const start = Number(at[1])
      const count = at[2] === undefined ? 1 : Number(at[2])
      hunk = {
        start: Math.max(1, start),
        end: Math.max(1, start + Math.max(count, 1) - 1),
        counts: false,
        expects: false,
        added: [],
        removed: [],
      }
      continue
    }
    if (hunk !== undefined && line.startsWith("-")) hunk.removed.push(line.slice(1))
    if (hunk !== undefined && line.startsWith("+")) hunk.added.push(line.slice(1))
    if (hunk !== undefined && line.startsWith("+") && !importLine.test(line.slice(1))) {
      hunk.counts = true
      if (expectation.test(line.slice(1))) hunk.expects = true
    }
  }
  close()
  return touched
}

export const touchedTests = (starts, ranges) => {
  const sorted = [...new Set(starts)].toSorted((a, b) => a - b)
  if (sorted.length === 0 || ranges.length === 0) return []
  if (ranges.some(([, end]) => end < sorted[0])) return sorted
  return sorted.filter((start, at) => {
    const end = at + 1 < sorted.length ? sorted[at + 1] - 1 : Number.POSITIVE_INFINITY
    return ranges.some(([from, to]) => from <= end && to >= start)
  })
}

export const excusesIn = (messages) =>
  messages
    .split("\n")
    .map((line) => excuse.exec(line.trim()))
    .filter((match) => match !== null)
    .map(([, file, why]) => ({ file: file.replace(/\/$/, ""), why }))

const excuseFor = (excuses, file) => excuses.find((each) => file === each.file || file.startsWith(`${each.file}/`))

export const modelTopics = (changes) => [
  ...new Set(changes.flatMap((change) => /^specs\/([^/]+)\/[^/]+\.(?:tla|cfg)$/.exec(change.file)?.[1] ?? [])),
]

export const planOf = ({ changes, touched, unitTests, replaysOf = () => [] }) => {
  const product = changes.filter(
    (change) => sideOf(change.file) === "product" || (change.status === "R" && sideOf(change.from) === "product"),
  )
  const tests = changes
    .filter((change) => change.status !== "D" && testName.test(change.file))
    .flatMap((change) => {
      const added = change.status === "A" || change.status === "C"
      const ranges = touched.get(change.file) ?? []
      if (!added && ranges.length === 0) return []
      const runner = unitTests.has(change.file) ? "vitest" : scriptTest.test(change.file) ? "script" : undefined
      return [{ file: change.file, added, ranges, runner }]
    })
  const listed = new Set(tests.map((test) => test.file))
  const replayed = modelTopics(changes).flatMap((topic) =>
    replaysOf(topic)
      .filter((file) => !listed.has(file) && unitTests.has(file))
      .map((file) => {
        listed.add(file)
        return { file, added: true, ranges: [], runner: "vitest" }
      }),
  )
  const storm = changes.some((change) => stormFiles.test(change.file) && !testName.test(change.file))
  return { product, tests: [...tests, ...replayed], storm }
}

const loadFailure = (result) => result.assertionResults.length === 0 && result.status === "failed"

export const judgeVitest = (test, report) => {
  const result = report?.testResults.find((each) => each.name.endsWith(`/${test.file}`))
  if (result === undefined) return { verdict: "unjudged", why: "vitest gave no result for it on the base" }
  if (result.hungAfter !== undefined) return { verdict: "fails", why: hungThere(result.hungAfter) }
  if (result.unjudged !== undefined) return { verdict: "unjudged", why: result.unjudged }
  if (loadFailure(result))
    return { verdict: "fails", why: `does not load there: ${(result.message ?? "").split("\n")[0].slice(0, 160)}` }
  const cases = result.assertionResults.filter((each) => each.status !== "skipped" && each.status !== "pending")
  const lines = cases.flatMap((each) => (each.location === undefined ? [] : [each.location.line]))
  const chosen = test.added ? undefined : new Set(touchedTests(lines, test.ranges))
  const judged = chosen === undefined ? cases : cases.filter((each) => chosen.has(each.location?.line))
  const failed = judged.filter((each) => each.status === "failed")
  const what = test.added ? "tests" : "new or changed tests"
  if (failed.length > 0) return { verdict: "fails", why: `${failed.length} of ${judged.length} ${what} fail there` }
  if (test.added || judged.some((each) => inRanges(each.location?.line, test.ranges)))
    return { verdict: "passes", why: `all ${judged.length} ${what} pass there` }
  const expecting = test.ranges.filter((range) => range[2] === true)
  const expectingStarts = new Set(touchedTests(lines, expecting))
  const changedExpectations = judged.filter((each) => expectingStarts.has(each.location?.line))
  if (changedExpectations.length > 0)
    return {
      verdict: "passes",
      why: `${changedExpectations.length} of its tests change what they expect, and they pass there`,
    }
  return {
    verdict: "unjudged",
    why: `its ${judged.length} changed tests pass there and none is new or changes what it expects, so it is an edit of tests that already held`,
  }
}

const inRanges = (line, ranges) => line !== undefined && ranges.some(([from, to]) => from <= line && line <= to)

const stem = (file) => file.replace(/(?:\/index)?\.[cm]?[jt]sx?$/, "")

export const helpersOf = (file, text, changes) => {
  const stems = new Map(changes.map((change) => [stem(change.file), change.file]))
  const imported = [...text.matchAll(/(?:from|import)\s*\(?\s*["'](\.{1,2}\/[^"']+)["']/g)].flatMap(
    ([, specifier]) => stems.get(stem(path.posix.join(path.posix.dirname(file), specifier))) ?? [],
  )
  return imported.some((each) => sideOf(each) === "product")
    ? []
    : imported.filter((each) => !each.startsWith("specs/"))
}

export const hungThere = (seconds) =>
  `it did not finish in ${seconds} s there, so the hang or slowness it guards is on the base`

export const judgeScript = (outcome, seconds) => {
  if (outcome.timedOut) return { verdict: "fails", why: hungThere(seconds) }
  return outcome.status === 0
    ? { verdict: "passes", why: "it passes there" }
    : { verdict: "fails", why: "it fails there" }
}

export const judgeStorm = (outcome, seconds) => {
  if (outcome.timedOut)
    return { verdict: "unjudged", why: `storm ran past ${seconds} s on the base, so it is not blamed` }
  if (outcome.status === 0)
    return {
      verdict: "passes",
      why: "storm keeps every rule and every saved trace on the base, with this change's rules",
    }
  if (outcome.status === 1) {
    const first = outcome.output.split("\n").find((line) => /^(?:fail|changed|fixed|stopped|back) /.test(line))
    return { verdict: "fails", why: `storm breaks there: ${(first ?? "exit 1").slice(0, 200)}` }
  }
  return { verdict: "unjudged", why: `storm could not run on the base, exit ${outcome.status}` }
}

const label = { fails: "fails on base", passes: "PASSES ON BASE", excused: "excused", unjudged: "not judged" }

export const reportLines = ({ base, rows, excuses, seconds }) => {
  const short = base.slice(0, 10)
  const lines = rows.map((row) => {
    const head = `${label[row.verdict].padEnd(15)}${row.file}: ${row.why}`
    return row.verdict === "passes"
      ? `${head}. ${row.file === stormKey ? "Storm" : "This test"} passes without the change it came with: make it fail on ${short}, or add the line "Not a guard: ${row.file}: <why>" to a commit message`
      : head
  })
  const used = new Set(rows.filter((row) => row.verdict === "excused").map((row) => row.excuse))
  for (const each of excuses)
    if (!used.has(each)) lines.push(`unused excuse  ${each.file}: names no file compared here`)
  const count = (verdict) => rows.filter((row) => row.verdict === verdict).length
  lines.push(
    `guards-on-base: ${rows.length} compared with ${short}'s product code in ${seconds} s: ${count("fails")} fail there, ${count("passes")} pass there, ${count("excused")} excused, ${count("unjudged")} not judged`,
  )
  return lines
}

export const summaryLines = (rows) => {
  const count = (verdict) => rows.filter((row) => row.verdict === verdict).length
  const listed = (verdict, title) =>
    rows.filter((row) => row.verdict === verdict).map((row) => `- ${title} \`${row.file}\`: ${row.why}`)
  return [
    "## guards-on-base",
    "",
    `${rows.length} test files: ${count("fails")} fail on the base, ${count("passes")} pass there, ${count("excused")} excused by a \`Not a guard:\` line, ${count("unjudged")} not judged`,
    "",
    ...listed("passes", "passes on base"),
    ...listed("excused", "Not a guard"),
    ...listed("unjudged", "not judged"),
  ]
}

const runFor = (folder, command, args, seconds) =>
  new Promise((resolve) => {
    const child = spawn(command, args, {
      cwd: folder,
      env: process.env,
      detached: true,
      stdio: ["ignore", "pipe", "pipe"],
    })
    let output = ""
    let timedOut = false
    child.stdout.on("data", (chunk) => (output += chunk))
    child.stderr.on("data", (chunk) => (output += chunk))
    const timer = setTimeout(() => {
      timedOut = true
      try {
        process.kill(-child.pid, "SIGKILL")
      } catch {}
    }, seconds * 1000)
    child.on("close", (status) => {
      clearTimeout(timer)
      resolve({ status: status ?? 1, output, timedOut })
    })
  })

const putBack = (git, folder, base, product) => {
  const fromBase = product.filter((change) => change.status !== "A").map((change) => change.from)
  const added = product.filter((change) => change.status === "A" || change.status === "R").map((change) => change.file)
  for (const file of added) fs.rmSync(path.join(folder, file), { force: true })
  if (fromBase.length > 0)
    succeeds(
      git(["restore", `--source=${base}`, "--worktree", "--", ...fromBase]),
      "could not put back the base's files",
    )
  return () => {
    const wrote = product.filter((change) => change.status !== "A").map((change) => change.from)
    const back = product.filter((change) => change.status !== "D").map((change) => change.file)
    for (const file of wrote.filter((file) => !back.includes(file))) fs.rmSync(path.join(folder, file), { force: true })
    if (back.length > 0)
      succeeds(git(["restore", "--source=HEAD", "--worktree", "--", ...back]), "could not put this change back")
  }
}

const filesPerRun = 6

const vitestRun = async (folder, files, seconds) => {
  const out = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "guards-on-base-")), "report.json")
  const args = [
    "node_modules/vitest/vitest.mjs",
    "run",
    "--reporter=json",
    `--outputFile=${out}`,
    "--includeTaskLocation",
  ]
  const ran = await runFor(folder, process.execPath, [...args, ...files], seconds)
  const written = !ran.timedOut && fs.existsSync(out) ? JSON.parse(fs.readFileSync(out, "utf8")).testResults : undefined
  fs.rmSync(path.dirname(out), { recursive: true, force: true })
  if (written !== undefined) return written
  if (ran.timedOut) return files.map((file) => ({ name: `/${file}`, hung: true }))
  const last = ran.output.trim().split("\n").at(-1) ?? ""
  return files.map((file) => ({ name: `/${file}`, unjudged: `vitest gave no result: ${last}` }))
}

export const vitestReport = async (folder, files, seconds, late, run = vitestRun) => {
  const testResults = []
  const each = async (batch) => {
    if (late() !== undefined) return batch.map((file) => ({ name: `/${file}`, unjudged: late() }))
    const results = await run(folder, batch, seconds)
    if (batch.length === 1 || !results.every((result) => result.hung)) return results
    const alone = []
    for (const file of batch) alone.push(...(await each([file])))
    return alone
  }
  for (let at = 0; at < files.length; at += filesPerRun)
    testResults.push(
      ...(await each(files.slice(at, at + filesPerRun))).map((result) =>
        result.hung ? { name: result.name, hungAfter: seconds } : result,
      ),
    )
  return { testResults }
}

export const guardsOnBase = async ({
  git,
  base: given,
  say,
  folder = root,
  limits = defaultLimits,
  now = () => Date.now(),
  annotate = false,
  summarize = () => {},
}) => {
  const started = now()
  const total = limits.total ?? defaultLimits.total
  const late = () =>
    now() - started >= total * 1000 ? `the check ran past its ${total} s in all, so it is not blamed` : undefined
  const base = succeeds(git(["merge-base", given, "HEAD"]), `could not find the merge base of ${given}`).trim()
  const changes = nameStatus(succeeds(git(["diff", "--name-status", "-M", base, "HEAD"]), "could not list the change"))
  let listedReplays
  const plan = planOf({
    changes,
    touched: touchedLines(
      succeeds(git(["diff", "-U0", "-M", "--no-color", base, "HEAD"]), "could not read the change"),
    ),
    unitTests: new Set(unitTestFiles(folder)),
    replaysOf: (topic) => (listedReplays ??= replays(folder)).find((each) => each.name === topic)?.by ?? [],
  })
  if (plan.tests.length === 0 && !plan.storm) {
    say("guards-on-base: this change adds or edits no test, so there is nothing to compare with the base.")
    return 0
  }
  if (plan.product.length === 0) {
    say(
      `guards-on-base: this change edits tests and no product code, so each of its ${plan.tests.length} test files checks behaviour that already held. Nothing is compared with the base.`,
    )
    return 0
  }
  const dirty = succeeds(git(["status", "--porcelain", "--untracked-files=no"]), "could not read the worktree")
  if (dirty.trim() !== "") {
    say(`guards-on-base: commit or set aside these changes first, since it swaps files in place:\n${dirty}`)
    return 2
  }
  const excuses = excusesIn(succeeds(git(["log", "--format=%B", `${base}..HEAD`]), "could not read the commits"))
  say(
    `guards-on-base: running ${plan.tests.length} test files${plan.storm ? " and storm" : ""} with ${plan.product.length} product files put back as ${base.slice(0, 10)} has them`,
  )
  const rows = []
  const verdicts = new Map()
  const restore = putBack(git, folder, base, plan.product)
  const onSignal = () => {
    restore()
    process.exit(130)
  }
  process.once("SIGINT", onSignal)
  process.once("SIGTERM", onSignal)
  try {
    const report = await vitestReport(
      folder,
      plan.tests.filter((test) => test.runner === "vitest").map((test) => test.file),
      limits.vitest,
      late,
    )
    for (const test of plan.tests) {
      if (test.runner === "vitest") verdicts.set(test.file, judgeVitest(test, report))
      else if (test.runner === "script")
        verdicts.set(
          test.file,
          late() === undefined
            ? judgeScript(await runFor(folder, process.execPath, [test.file], limits.script), limits.script)
            : { verdict: "unjudged", why: late() },
        )
      else
        verdicts.set(test.file, {
          verdict: "unjudged",
          why: "a browser or journey spec needs a built app, so a reviewer judges it",
        })
    }
    if (plan.storm)
      verdicts.set(
        stormKey,
        late() === undefined
          ? judgeStorm(await runFor(folder, process.execPath, ["tooling/storm/storm.mjs"], limits.storm), limits.storm)
          : { verdict: "unjudged", why: late() },
      )
  } finally {
    restore()
    process.off("SIGINT", onSignal)
    process.off("SIGTERM", onSignal)
  }
  const kept = changes.filter((change) => change.status !== "D" && !testName.test(change.file))
  for (const [file, judged] of verdicts) {
    const helpers =
      judged.verdict === "passes" && file !== stormKey
        ? helpersOf(file, fs.readFileSync(path.join(folder, file), "utf8"), kept)
        : []
    if (helpers.length > 0) {
      rows.push({
        file,
        verdict: "unjudged",
        why: `it tests ${helpers.join(", ")}, which this change adds or edits and which is not product code, so it stays as the change has it`,
      })
      continue
    }
    const excused = judged.verdict === "passes" ? excuseFor(excuses, file) : undefined
    rows.push(
      excused === undefined ? { file, ...judged } : { file, verdict: "excused", why: excused.why, excuse: excused },
    )
  }
  for (const line of reportLines({ base, rows, excuses, seconds: Math.round((now() - started) / 1000) })) say(line)
  summarize(summaryLines(rows))
  if (annotate)
    for (const row of rows.filter((each) => each.verdict === "passes"))
      say(
        `::error${row.file === stormKey ? "" : ` file=${row.file}`},title=passes on base::PASSES ON BASE ${row.file}: ${row.why}`,
      )
  return rows.some((row) => row.verdict === "passes") ? 1 : 0
}

if (process.argv[1] && path.resolve(process.argv[1]) === self) {
  const at = process.argv.indexOf("--base")
  const base = at === -1 ? "origin/main" : process.argv[at + 1]
  process.exit(
    await guardsOnBase({
      git: runner("git", root),
      base,
      say: (line) => console.log(line),
      annotate: process.env.GITHUB_ACTIONS === "true",
      summarize: (lines) =>
        process.env.GITHUB_STEP_SUMMARY && fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${lines.join("\n")}\n`),
    }),
  )
}
