import { execFile } from "node:child_process"
import { homedir } from "node:os"
import path from "node:path"
import { promisify } from "node:util"
import { fileURLToPath } from "node:url"
import { listenForInterrupt } from "../../../.agents/skills/verify-airdesign/bin/interruptions.mjs"
import { briefs, briefText } from "./briefs.mjs"
import { newFolder, readJson, writeJson } from "./files.mjs"

const exec = promisify(execFile)
const verify = fileURLToPath(
  new URL("../../../.agents/skills/verify-airdesign/bin/verify-airdesign.mjs", import.meta.url),
)
const journey = fileURLToPath(new URL("./journey.mjs", import.meta.url))

const sessionModelVariables = new Set(["ANTHROPIC_BASE_URL", "ANTHROPIC_AUTH_TOKEN"])
const stackEnv = Object.fromEntries(Object.entries(process.env).filter(([name]) => !sessionModelVariables.has(name)))

async function stack(args, options) {
  try {
    const { stdout, stderr } = await exec(process.execPath, [verify, ...args], options)
    if (stderr) process.stderr.write(stderr)
    return JSON.parse(stdout.trim().split("\n").at(-1))
  } catch (error) {
    throw new Error(`verify-airdesign ${args[0]} failed\n${error.stderr ?? ""}${error.stdout ?? ""}`, { cause: error })
  }
}

export async function runArm({
  arm,
  out,
  briefIds = Object.keys(briefs),
  runs = 3,
  modelKeyEnv,
  model,
  effort,
  noBuild,
  timeout = 600_000,
}) {
  if (!/^[a-z0-9][a-z0-9-]*$/i.test(arm ?? "")) throw new Error("--arm needs a label using letters, digits and hyphens")
  if (!Number.isSafeInteger(runs) || runs < 1) throw new Error("--runs needs a positive integer")
  if (!Number.isSafeInteger(timeout) || timeout < 1) throw new Error("--timeout-ms needs a positive integer")
  if (new Set(briefIds).size !== briefIds.length) throw new Error("List each brief only once")
  briefIds.forEach(briefText)
  const key = modelKeyEnv ?? (process.env.AIRA_EVAL_KEY ? "AIRA_EVAL_KEY" : undefined)
  if (key !== undefined && !process.env[key]) throw new Error(`The variable ${key} is empty or unset`)
  const folder = path.resolve(out ?? path.join("test-results", "aira-eval", arm))
  newFolder(folder)
  const stopped = new AbortController()
  const unlisten = listenForInterrupt((signal) => stopped.abort(new Error(`Interrupted by ${signal}`)))
  const args = [
    "launch",
    ...(key ? ["--model-key-env", key] : []),
    ...(model ? ["--model", model] : []),
    ...(effort ? ["--effort", effort] : []),
    ...(noBuild ? ["--no-build"] : []),
  ]
  let launched
  try {
    launched = await stack(args, { signal: stopped.signal, env: stackEnv })
    const doctor = await stack(["doctor", launched.run], { signal: stopped.signal })
    const state = readJson(path.join(homedir(), "tmp/verify-airdesign-scratch", launched.run, "state.json"))
    writeJson(path.join(folder, "arm.json"), {
      arm,
      mode: key ? "live" : "scripted",
      model: state.aira.model,
      effort: state.aira.effort,
      briefIds,
      runs,
      commit: state.commit,
      stack: launched.run,
      verifyEvidence: launched.evidence,
      load: doctor.load,
    })
    const env = { ...stackEnv }
    if (key) delete env[key]
    delete env.AIRA_EVAL_KEY
    for (const id of briefIds) {
      for (let sample = 1; sample <= runs; sample += 1) {
        stopped.signal.throwIfAborted()
        const dir = path.join(folder, `${id}-${sample}`)
        newFolder(dir)
        process.stdout.write(`${arm} ${id} ${sample}/${runs}\n`)
        await stack(["journey", launched.run, journey], {
          signal: stopped.signal,
          env: { ...env, AIRA_EVAL_JOB: JSON.stringify({ id, sample, dir, live: key !== undefined, timeout }) },
        })
      }
    }
    return folder
  } finally {
    try {
      if (launched) {
        const cleaned = await stack(["stop", launched.run])
        if (cleaned.left.length > 0) throw new Error(JSON.stringify(cleaned))
      }
    } finally {
      unlisten()
    }
  }
}
