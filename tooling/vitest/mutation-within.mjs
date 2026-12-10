import { spawn } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { streamVariable } from "./mutation-stream.mjs"

const child = fileURLToPath(new URL("./mutation-child.mjs", import.meta.url))
export const requestVariable = "AIRDESIGN_MUTATION_REQUEST"
const tempDir = ".stryker-tmp"

const sandboxesIn = (cwd) => {
  const folder = path.join(cwd, tempDir)
  return fs.existsSync(folder) ? fs.readdirSync(folder).map((name) => path.join(folder, name)) : []
}

const readJson = (file) => (fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : undefined)

export const streamed = (text) => {
  const lines = text
    .split("\n")
    .filter(Boolean)
    .map((line) => JSON.parse(line))
  const plan = lines.find((line) => line.planned !== undefined)
  const tested = new Map(lines.filter((line) => line.tested !== undefined).map(({ tested }) => [tested.id, tested]))
  return { planned: plan?.planned, mutants: [...tested.values()] }
}

export const runMutantsWithin = ({ mutate, tests, cwd, configFile, concurrency, seconds }) =>
  new Promise((resolve, reject) => {
    const folder = fs.mkdtempSync(path.join(os.tmpdir(), "mutation-within-"))
    const stream = path.join(folder, "stream.jsonl")
    const done = path.join(folder, "done.json")
    fs.writeFileSync(stream, "")
    const before = new Set(sandboxesIn(cwd))
    let stopped = false
    const running = spawn(process.execPath, [child], {
      cwd,
      env: {
        ...process.env,
        [streamVariable]: stream,
        [requestVariable]: JSON.stringify({ mutate, tests, cwd, configFile, concurrency, done }),
      },
      stdio: ["ignore", "inherit", "inherit"],
      detached: true,
    })
    const timer = setTimeout(() => {
      stopped = true
      try {
        process.kill(-running.pid, "SIGKILL")
      } catch {}
    }, seconds * 1000)
    running.on("close", () => {
      clearTimeout(timer)
      const finished = readJson(done)
      const { planned, mutants } = streamed(fs.readFileSync(stream, "utf8"))
      for (const sandbox of sandboxesIn(cwd).filter((each) => !before.has(each)))
        fs.rmSync(sandbox, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 })
      fs.rmSync(folder, { recursive: true, force: true })
      const relative = (each) => path.relative(cwd, path.resolve(cwd, each))
      if (finished?.error !== undefined) return reject(new Error(finished.error))
      if (finished === undefined && !stopped) return reject(new Error("the mutation run ended before it gave a result"))
      resolve({
        stopped,
        planned: planned?.map(relative),
        mutants: (finished?.mutants ?? mutants).map((mutant) => ({ ...mutant, fileName: relative(mutant.fileName) })),
      })
    })
  })
