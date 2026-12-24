import { execFileSync, spawn, spawnSync } from "node:child_process"
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { createRequire } from "node:module"
import { availableParallelism } from "node:os"
import path from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"
import { worktreeFiles } from "../../../../tooling/shared/git-files.mjs"
import { browserEnv } from "./browser.mjs"
import { load } from "./load.mjs"
import { importGraph } from "../../../../tooling/gate/reached-script-tests.mjs"
import { driveGraph, journeysRerun } from "./prove-drives.mjs"
import { proofPlan } from "./prove-plan.mjs"
import { changedFiles, failedTests, rerunCommand, suiteRules, testsRun } from "./suites.mjs"

const { onCi, workerLimit, workerOverrideName } = createRequire(import.meta.url)("../../../../tests/browser-workers.ts")
const cli = fileURLToPath(new URL("./verify-airdesign.mjs", import.meta.url))
const vitest = "node_modules/vitest/vitest.mjs"
const kinds = ["unit-tests", "script-tests", "model-check", "browser-tests", "journeys", "look", "bench"]
const optIn = { bench: "bench suggested: pnpm prove --bench" }

const git = (repo, args) => execFileSync("git", args, { cwd: repo, encoding: "utf8" }).trim()
const fromRepo = (repo, file) => import(pathToFileURL(path.join(repo, file)).href)

const screenAreas = (repo, files) => {
  const screens = {}
  for (const file of files) {
    const area = /^apps\/web\/src\/([^/]+)\//.exec(file)?.[1]
    if (area === undefined || !/\.(ts|tsx)$/.test(file) || /\.test\./.test(file)) continue
    const text = readFileSync(path.join(repo, file), "utf8")
    for (const [, screen] of text.matchAll(/"(\/screens\/s[0-9a-z-]+)"/g)) screens[screen] ??= area
  }
  return screens
}

const copyReaders = (repo, files) => {
  const readers = {}
  for (const file of [...files].sort()) {
    if (!/^apps\/web\/src\/.+\.(ts|tsx)$/.test(file) || /\.test\./.test(file)) continue
    const text = readFileSync(path.join(repo, file), "utf8")
    const inCopy = file.startsWith("apps/web/src/copy/")
    for (const [, near, name] of text.matchAll(/from "(?:@\/copy\/|(?:\.\.\/)+copy\/|(\.\/))([a-z0-9-]+)"/g))
      if (near === undefined || inCopy) (readers[`apps/web/src/copy/${name}.ts`] ??= []).push(file)
  }
  return readers
}

const movedSpecs = (repo, base) => {
  if (!existsSync(path.join(repo, "tooling/specs/spec-sync.mjs"))) return []
  return execFileSync(process.execPath, ["tooling/specs/spec-sync.mjs", "--since", base], {
    cwd: repo,
    encoding: "utf8",
  })
    .split("\n")
    .filter(Boolean)
}

export const readFacts = async (repo, against) => {
  const base = git(repo, ["merge-base", against, "HEAD"])
  const { states } = await import("../look/states.mjs")
  const { replays } = await fromRepo(repo, "tooling/test-selection/spec-replays.mjs")
  const { testReads } = await fromRepo(repo, "tooling/gate/test-reads.mjs")
  const files = new Set(worktreeFiles(repo))
  return {
    base,
    head: git(repo, ["rev-parse", "HEAD"]),
    changed: changedFiles(repo, against),
    moved: movedSpecs(repo, base),
    screens: screenAreas(repo, files),
    states: states.map(({ name, design }) => ({ name, design: design ?? null })),
    replays: replays(repo),
    scripts: importGraph(repo, files, "scripts", /\.mjs$/),
    reads: testReads(repo, [...files]),
    browser: importGraph(repo, files, "tests/browser", /\.(ts|mts)$/),
    browserWorkers:
      workerLimit({
        cores: availableParallelism(),
        ci: onCi(process.env),
        override: process.env[workerOverrideName],
      }) ?? 1,
    drives: driveGraph({
      files: [...files],
      states,
      read: (file) => readFileSync(path.join(repo, file), "utf8"),
    }),
    copy: copyReaders(repo, files),
    rules: suiteRules(repo),
  }
}

const exec = (repo, [command, args], env, log) =>
  new Promise((resolve) => {
    const child = spawn(command, args, { cwd: repo, env: { ...process.env, ...env } })
    let output = ""
    const take = (chunk) => {
      output += chunk
      appendFileSync(log, chunk)
    }
    child.stdout.on("data", take)
    child.stderr.on("data", take)
    child.on("error", (error) => {
      take(`${error.message}\n`)
      resolve({ status: 1, output })
    })
    child.on("close", (status) => resolve({ status: status ?? 1, output }))
  })

const lastJson = (output) => JSON.parse(output.split("\n").findLast((line) => line.startsWith("{")) ?? "{}")

const readJson = (file) => (existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : undefined)

export const onlyKinds = (value) => {
  const asked = value.split(",")
  const unknown = asked.filter((each) => !kinds.includes(each))
  if (unknown.length > 0)
    throw new Error(`--only does not know "${unknown.join(", ")}"; the steps are ${kinds.join(", ")}`)
  return asked
}

export const playwrightResult = ({ status }, report, log, rerun, asked = []) => {
  const stats = report?.stats ?? {}
  const total = (stats.expected ?? 0) + (stats.unexpected ?? 0) + (stats.flaky ?? 0)
  const ran = testsRun(report ?? {})
  const missed = asked.filter((name) => !ran.includes(name))
  const passed = status === 0 && total > 0 && missed.length === 0
  const never = missed.length === 0 ? "" : `, never ran: ${missed.join(", ")}`
  return {
    passed,
    result:
      total === 0
        ? `FAILED before any test ran: ${log}`
        : `${passed ? "PASSED" : "FAILED"} ${String(stats.expected ?? 0)}/${String(total)}${never}`,
    rerun: status === 0 ? undefined : rerun(failedTests(report ?? {})),
  }
}

export const lookResult = ({ status, output }, sheet, log) => {
  const answer = lastJson(output)
  if (status !== 0 || answer.states === undefined)
    return { passed: false, result: `FAILED before the sheet was written, see ${log}` }
  const passed = !answer.failed
  const states = passed
    ? `PASSED ${String(answer.states)} states`
    : `FAILED ${String(answer.failed)} of ${String(answer.states)} states (${answer.unreached.join(", ")})`
  return { passed, result: `${states}, findings ${String(answer.count)}, sheet ${answer.summary ?? sheet}` }
}

export const budgetedUnitStep = ({ picked, budgetSeconds, json, runSelected }) => {
  const deferred = Math.max(0, picked.reach - picked.files.length)
  const what = `gate budget (${String(budgetSeconds)} s): ${String(picked.files.length)} of ${String(picked.reach)} reached unit files${deferred > 0 ? ` (${String(deferred)} deferred to ci)` : ""}`
  if (picked.files.length === 0) {
    return {
      lane: "small",
      what,
      go: async () => ({
        passed: true,
        result:
          picked.reach === 0
            ? "no test file reaches them"
            : `PASSED 0 local tests; ci runs all ${String(picked.reach)} reached unit files`,
      }),
    }
  }
  return {
    lane: "small",
    what,
    go: async () => runSelected(picked.files, json),
  }
}

export const proveCommand = async (args, { repo, evidenceRoot }) => {
  const flag = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined)
  const only = args.includes("--only") ? onlyKinds(flag("--only") ?? "") : kinds
  const plan = proofPlan(await readFacts(repo, flag("--base") ?? "origin/main"))
  if (args.includes("--plan")) return plan
  const out = path.join(evidenceRoot, `prove-${new Date().toISOString().replace(/[:.]/g, "-")}`)
  mkdirSync(out, { recursive: true })
  const { takeMachineLock, smallLaneCommand } = await fromRepo(repo, "tooling/check/machine-lock.mjs")
  const { specCache } = await fromRepo(repo, "tooling/check/check-steps.mjs")
  const specEnv = { AIRDESIGN_SPEC_CACHE: specCache }
  const run = (lane, command, args) => (lane === "small" ? smallLaneCommand(command, args) : [command, args])
  const tests = (lane, files, json) =>
    run(lane, "node", [
      vitest,
      "run",
      ...(lane === "small" ? ["--maxWorkers=2"] : []),
      "--reporter=default",
      "--reporter=json",
      `--outputFile.json=${json}`,
      ...files,
    ])
  const vitestResult = (ran, json) => {
    const report = readJson(json)
    const failed = (report?.testResults ?? [])
      .filter((result) => result.status === "failed")
      .map((result) => path.relative(repo, result.name))
    return {
      passed: ran.status === 0,
      result: `${ran.status === 0 ? "PASSED" : "FAILED"} ${String(report?.numPassedTests ?? 0)} tests${failed.length > 0 ? `, failed ${String(report.numFailedTests)}` : ""}`,
      rerun: failed.length > 0 ? `node ${vitest} run ${failed.join(" ")}` : undefined,
    }
  }

  const steps = {
    "unit-tests": async (_step, log) => {
      const { selectLocalUnitTests, unitSecondsBudget } = await fromRepo(repo, "tooling/gate/gate.mjs")
      const picked = await selectLocalUnitTests({
        folderRoot: repo,
        base: plan.base,
        changed: plan.changed,
        tempDir: out,
      })
      return budgetedUnitStep({
        picked,
        budgetSeconds: unitSecondsBudget,
        json: path.join(out, "unit.json"),
        runSelected: async (files, json) =>
          vitestResult(
            await exec(
              repo,
              run("small", "node", ["tooling/test-selection/selected-unit-tests.mjs", "2", `--json=${json}`, ...files]),
              specEnv,
              log,
            ),
            json,
          ),
      })
    },
    "script-tests": async (step, log) => ({
      lane: "small",
      what: step.files.join(", "),
      go: async () => {
        const failed = []
        for (const file of step.files)
          if ((await exec(repo, run("small", "node", [file]), {}, log)).status !== 0) failed.push(file)
        return {
          passed: failed.length === 0,
          result: failed.length === 0 ? `PASSED ${String(step.files.length)} files` : `FAILED ${failed.join(", ")}`,
          rerun: failed.length > 0 ? failed.map((file) => `node ${file}`).join("; ") : undefined,
        }
      },
    }),
    "model-check": async (step, log) => ({
      lane: "small",
      what: `${step.topics.join(", ")}: TLC, then ${step.replays.join(", ") || "no replay"}`,
      go: async () => {
        const tlc = await exec(
          repo,
          run("small", "node", ["tooling/specs/check-specs.mjs", ...step.topics]),
          specEnv,
          log,
        )
        if (tlc.status !== 0)
          return { passed: false, result: "FAILED in TLC", rerun: `pnpm check:specs ${step.topics.join(" ")}` }
        if (step.replays.length === 0) return { passed: true, result: "PASSED TLC" }
        const json = path.join(out, "replays.json")
        return vitestResult(await exec(repo, tests("small", step.replays, json), specEnv, log), json)
      },
    }),
    "browser-tests": async (step, log) => {
      const limited = spawnSync("systemd-run", ["--user", "--scope", "--quiet", "true"]).status === 0
      const playwright = [
        "test:browser",
        ...step.specs,
        `--repeat-each=${String(step.repeat)}`,
        `--workers=${String(step.workers)}`,
        "--reporter=line,json",
      ]
      const command = limited
        ? ["systemd-run", ["--user", "--scope", "--quiet", "-p", `CPUQuota=${step.cpu}`, "pnpm", ...playwright]]
        : ["pnpm", playwright]
      const report = path.join(out, "browser.json")
      return {
        lane: "full",
        what: `${step.specs.join(", ")} x${String(step.repeat)} on ${String(step.workers)} worker${step.workers === 1 ? "" : "s"}, ${limited ? `CPU ${step.cpu}` : "no CPU limit: systemd-run --user is missing"}`,
        go: async () => {
          const ran = await exec(
            repo,
            command,
            { ...browserEnv(process.env), PLAYWRIGHT_JSON_OUTPUT_FILE: report },
            log,
          )
          return playwrightResult(ran, readJson(report), log, (failed) => rerunCommand("browser-tests", failed))
        },
      }
    },
    journeys: async (step, log) => {
      const report = path.join(out, "journeys.json")
      return {
        lane: "full",
        what: step.journeys.join(", "),
        go: async () => {
          const ran = await exec(
            repo,
            ["pnpm", ["test:journeys"]],
            {
              ...browserEnv(process.env),
              JOURNEYS_CHANGED: JSON.stringify(step.journeys),
              JOURNEYS_SHARD: "",
              JOURNEYS_REPORT: report,
            },
            log,
          )
          return playwrightResult(ran, readJson(report), log, journeysRerun, step.journeys)
        },
      }
    },
    look: async (step, log) => ({
      lane: "full",
      what: `${String(step.states.length)} states`,
      go: async () => {
        const launched = await exec(repo, ["node", [cli, "launch"]], {}, log)
        const stack = lastJson(launched.output).run
        if (launched.status !== 0 || stack === undefined)
          return { passed: false, result: `FAILED to launch, see ${log}` }
        try {
          const sheet = path.join(out, "sheet")
          const looked = await exec(
            repo,
            ["node", [cli, "sheet", stack, "--only", step.states.join(","), "--out", sheet]],
            {},
            `${log}.sheet`,
          )
          return lookResult(looked, sheet, `${log}.sheet`)
        } finally {
          await exec(repo, ["node", [cli, "stop", stack]], {}, `${log}.stop`)
        }
      },
    }),
    bench: async (step, log) => ({
      lane: "full",
      what: "bench of this branch against its merge base, CPU throttle 4",
      go: async () => {
        const ran = await exec(repo, ["node", [cli, "bench", "--base", plan.base]], {}, log)
        const answer = lastJson(ran.output)
        const said = answer.slower?.length > 0 ? `SLOWER ${answer.slower.join(", ")}` : "FAILED"
        return {
          passed: ran.status === 0,
          result: `${ran.status === 0 ? "no case slower" : said}, ${answer.report ?? log}`,
          rerun: ran.status === 0 ? undefined : "pnpm prove --bench --only bench",
        }
      },
    }),
  }

  const say = (line) => process.stderr.write(`${line}\n`)
  say(
    `prove: ${String(plan.changed.length)} changed files against ${flag("--base") ?? "origin/main"} (merge base ${plan.base.slice(0, 8)})`,
  )
  const rows = []
  const notRun = []
  let held
  const letGo = async () => {
    await held?.release({ status: held.failed ? "failed" : "passed" })
    held = undefined
  }
  try {
    for (const step of plan.steps) {
      if (step.kind === "note") {
        say(`note      ${step.text}`)
        notRun.push(step.text)
        continue
      }
      if (!only.includes(step.kind) || (step.kind in optIn && !args.includes(`--${step.kind}`))) {
        const why = only.includes(step.kind) ? optIn[step.kind] : "left out by --only"
        say(why === optIn.bench ? why : `${step.kind.padEnd(9)} not run: ${why}`)
        notRun.push(`${step.kind} (${why})`)
        continue
      }
      const log = path.join(out, `${step.kind}.log`)
      const { lane, what, go } = await steps[step.kind](step, log)
      const queued = Date.now()
      if (held?.lane !== lane) {
        await letGo()
        held = { lane, failed: false, release: await takeMachineLock({ job: `prove-${step.kind}`, lane, say }) }
      }
      const before = load()
      const started = Date.now()
      const done = await go()
      if (!done.passed) held.failed = true
      const after = load()
      const row = {
        kind: step.kind,
        what,
        lane,
        ...done,
        waited: Math.round((started - queued) / 1000),
        seconds: Math.round((Date.now() - started) / 1000),
        load: `${String(before.oneMinute)} -> ${String(after.oneMinute)} / ${String(after.cores)}`,
        log,
      }
      rows.push(row)
      const waited = row.waited > 1 ? `, waited ${String(row.waited)} s` : ""
      say(`${step.kind.padEnd(9)} ${what}   ${lane} lane${waited}   ${row.result} in ${String(row.seconds)} s`)
      if (row.rerun) say(`rerun     ${row.rerun}`)
    }
  } finally {
    await letGo()
  }
  for (const kind of kinds.filter((each) => !plan.steps.some((step) => step.kind === each)))
    notRun.push(`${kind} (not touched)`)
  say(`note      ci also runs: ${plan.ciAlso.join(", ")}`)
  const branch = git(repo, ["rev-parse", "--abbrev-ref", "HEAD"])
  const reruns = rows.filter((row) => row.rerun).map((row) => `- ${row.kind}: \`${row.rerun}\``)
  const proof = [
    `# Proof for ${branch} at ${plan.head.slice(0, 8)} (base ${plan.base.slice(0, 8)})`,
    "",
    "| step | what ran | result | seconds | load start -> end / cores |",
    "| --- | --- | --- | --- | --- |",
    ...rows.map(
      (row) => `| ${row.kind} | ${row.what}, ${row.lane} lane | ${row.result} | ${String(row.seconds)} | ${row.load} |`,
    ),
    "",
    `Not run: ${notRun.join("; ") || "nothing"}.`,
    `ci also runs: ${plan.ciAlso.join(", ")}.`,
    ...(reruns.length > 0 ? ["", "Rerun a failure alone:", ...reruns] : []),
    "",
  ].join("\n")
  const file = path.join(out, "proof.md")
  writeFileSync(file, proof)
  say(`proof: ${file}`)
  const passed = rows.every((row) => row.passed)
  if (!passed) process.exitCode = 1
  return { command: "prove", passed, proof: file }
}
