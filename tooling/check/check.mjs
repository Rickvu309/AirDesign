import { spawn, spawnSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { changesFrom, checkSteps, onCi, partOf, shardOf } from "./check-steps.mjs"
import { failedTests } from "../shared/failed-tests.mjs"
import { takeMachineLock } from "./machine-lock.mjs"
import { timeMetric } from "./metrics.mjs"

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..")

const isLane = (entry) => Array.isArray(entry[0])

export const stepsOf = (entry) => (isLane(entry) ? entry : [entry])

export const keepSteps = (chosen, keep) =>
  chosen
    .map((stage) =>
      stage
        .map((entry) => (isLane(entry) ? entry.filter(keep) : keep(entry) ? entry : []))
        .filter((kept) => kept.length > 0),
    )
    .filter((stage) => stage.length > 0)

export const localRefusal = (chosen, ci) =>
  !ci && chosen.some((stage) => stage.some((entry) => stepsOf(entry).some(([name]) => name === "unit-tests")))
    ? "pnpm check runs every unit test, which only ci does. Run pnpm gate here."
    : undefined

export const runCheck = async ({ chosen, lock, run, all = false, eventName = "", failedFiles = new Set() }) => {
  const failed = []
  let hung = false
  const runStep = async (step) => {
    const status = await run(step)
    if (status === "hung") {
      hung = true
      failed.push(step[0])
    } else if (status !== 0 && !checkSteps.warns(step[0], eventName)) failed.push(step[0])
  }
  const beforeLine = ([name]) => lock !== undefined && checkSteps.isPreflight(name)
  const cheap = chosen.flatMap((stage) => stage.flatMap(stepsOf)).filter(beforeLine)
  await Promise.all(cheap.map(runStep))
  if (failed.length > 0 && !all) return { failed, ranSteps: false, early: true }
  const remaining = keepSteps(chosen, (step) => !beforeLine(step))
  const release = await lock?.()
  let ranSteps = true
  try {
    const runLane = async (entry) => {
      for (const step of stepsOf(entry)) {
        if (failed.includes(checkSteps.needs(step[0]))) continue
        await runStep(step)
        if (failed.includes(step[0]) && !all && !hung) return
      }
    }
    for (const [index, stage] of remaining.entries()) {
      await Promise.all(stage.map(runLane))
      if (failed.length > 0 && !all && !hung && !checkSteps.mayPush(failed, true)) {
        ranSteps = index === remaining.length - 1
        break
      }
    }
    return { failed, ranSteps }
  } finally {
    await release?.({
      status: failed.length === 0 ? "passed" : `failed ${failed.join(" ")}`,
      files: failed.length === 0 || failedFiles.size === 0 ? undefined : [...failedFiles].join(" "),
    })
  }
}

const groups = new Map()

const stopGroup = (pid, signal = "SIGKILL") => {
  try {
    process.kill(-pid, signal)
  } catch {}
}

export const stopEveryGroup = (signal) => {
  for (const pid of groups.keys()) stopGroup(pid, signal)
}

export const spawnGroup = (name, command, args, options) => {
  const child = spawn(command, args, { ...options, detached: true })
  if (child.pid !== undefined) groups.set(child.pid, name)
  child.once("close", () => {
    if (groups.delete(child.pid)) stopGroup(child.pid)
  })
  return child
}

const stillRunning = (pid) =>
  spawnSync("ps", ["-e", "-o", "pgid=,pid=,etime=,args="], { encoding: "utf8", timeout: 1000, killSignal: "SIGKILL" })
    .stdout?.split("\n")
    .filter((line) => line.trim().split(/\s+/)[0] === String(pid))
    .map((line) => line.trim().split(/\s+/).slice(1).join(" "))
    .join("\n") ?? "process list unavailable"

const hungLine = (name, command, args, limit, running) =>
  `${name} hung: ${[command, ...args].join(" ")} did not exit within ${limit} s, so check stopped it and every process it started. Still running then (pid, elapsed, command):\n${running}\n`

const print = (text, stream) => (stream === "error" ? process.stderr : process.stdout).write(text)

const passText = (name, seconds, output, { live, foldPass }) => {
  const show = !live && checkSteps.showsOutput(name) ? output : ""
  const body = show.trim() === "" ? [] : show.trimEnd().split("\n")
  return foldPass && body.length > 8
    ? `ok ${name} ${seconds}s, ${body.length} lines of output\n`
    : `${show}ok ${name} ${seconds}s\n`
}

export const stepRunner =
  ({ limitOf, say = print, eventName = "", failedFiles = new Set(), live = false, onFinish, foldPass = false }) =>
  ([name, command, args, extra]) =>
    new Promise((resolve) => {
      const limit = limitOf(name)
      const started = Date.now()
      if (live) say(`start ${name}\n`)
      const options = { cwd: root, env: extra ? { ...process.env, ...extra } : process.env }
      const child = limit === undefined ? spawn(command, args, options) : spawnGroup(name, command, args, options)
      let output = ""
      let hung = false
      let finished = false
      const record = (chunk, stream) => {
        output += chunk
        if (live) say(chunk, stream)
      }
      child.stdout.setEncoding("utf8").on("data", (chunk) => record(chunk))
      child.stderr.setEncoding("utf8").on("data", (chunk) => record(chunk, "error"))
      const timer =
        limit === undefined
          ? undefined
          : setTimeout(() => {
              hung = true
              record(`\n${hungLine(name, command, args, limit, stillRunning(child.pid))}`, "error")
              stopGroup(child.pid)
              child.stdout.destroy()
              child.stderr.destroy()
            }, limit * 1000)
      const finish = (status) => {
        if (finished) return
        finished = true
        clearTimeout(timer)
        const seconds = ((Date.now() - started) / 1000).toFixed(1)
        const resolved = hung ? "hung" : status
        const hint = checkSteps.failureHint(name)
        const held =
          onFinish?.({
            name,
            command,
            args,
            env: extra,
            status: resolved,
            seconds,
            output,
            hint,
          }) === "hold"
        if (!held) {
          if (status !== 0 || hung) {
            const prefix = live ? "" : output
            const newline = output && !output.endsWith("\n") ? "\n" : ""
            say(
              `${prefix}${newline}${checkSteps.warns(name, eventName) && !hung ? "warn" : "fail"} ${name} ${seconds}s\n`,
              "error",
            )
          } else {
            say(passText(name, seconds, output, { live, foldPass }))
          }
          if (status !== 0 && hint !== undefined) say(`${hint}\n`, "error")
        }
        if (status !== 0) for (const test of failedTests(output)) failedFiles.add(test.file)
        resolve(resolved)
      }
      child.on("error", (error) => {
        record(`${error.message}\n`, "error")
        finish(1)
      })
      child.on("close", (status, signal) => {
        if (!hung && signal !== null) record(`\n${name} stopped by ${signal}\n`, "error")
        finish(status ?? 1)
      })
    })

export const run = stepRunner({ limitOf: (name) => checkSteps.stepLimit(name, false) })

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.on("exit", () => stopEveryGroup())
  for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"]) {
    process.once(signal, () => {
      const running = [...groups.values()]
      if (running.length > 0) fs.writeSync(2, `\ncheck stopped by ${signal} while running ${running.join(", ")}\n`)
      process.exit(128 + os.constants.signals[signal])
    })
  }
  const ci = onCi(process.env)
  const eventName = process.env.GITHUB_EVENT_NAME
  const part = partOf(process.argv)
  const chosen = checkSteps.stagesFor(part, ci, shardOf(process.argv), changesFrom(process.env))
  const refused = localRefusal(chosen, ci)
  if (refused !== undefined) {
    console.error(refused)
    process.exit(1)
  }
  const ownTemp = fs.mkdtempSync(path.join(os.tmpdir(), "check-"))
  const previousTemp = process.env.TMPDIR
  process.env.TMPDIR = ownTemp
  let checkStarted
  const failedFiles = new Set()
  let result
  try {
    result = await runCheck({
      eventName,
      chosen,
      all: process.argv.includes("--all"),
      failedFiles,
      run: stepRunner({ limitOf: (name) => checkSteps.stepLimit(name, ci), eventName, failedFiles, live: ci }),
      lock: async () => {
        const release = await takeMachineLock()
        checkStarted = Date.now()
        return release
      },
    })
  } finally {
    fs.rmSync(ownTemp, { recursive: true, force: true })
    if (previousTemp === undefined) delete process.env.TMPDIR
    else process.env.TMPDIR = previousTemp
  }
  const { failed, early } = result
  if (early)
    console.error(
      `failed before the line: ${failed.join(", ")}. Nothing waited for the machine; fix it and run pnpm check again.`,
    )
  if (checkStarted !== undefined) {
    const checkSeconds = timeMetric(root, "check-duration", checkStarted)
    console.log(checkSeconds.line)
    if (checkSeconds.over !== undefined) console.error(checkSeconds.over)
  }
  if (failed.length > 0) {
    console.error(`failed: ${failed.join(", ")}`)
    process.exitCode = 1
  }
}
