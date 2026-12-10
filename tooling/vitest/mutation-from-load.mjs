import { spawn } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"

const root = path.resolve(import.meta.dirname, "..", "..")
const recheckSeconds = 300

const coveringFiles = (mutant) => [...new Set((mutant.coveredBy ?? []).map((id) => id.split("#")[0]))].sort()

const verdictOf = (report) => {
  if (report === undefined || report.numTotalTests === 0) return undefined
  return report.numFailedTests > 0 ? "Killed" : report.numPassedTests > 0 ? "Survived" : undefined
}

const runTests = (args, options, seconds) =>
  new Promise((resolve) => {
    const out = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "mutation-from-load-")), "report.json")
    const child = spawn(process.execPath, [...args, "--reporter=json", `--outputFile=${out}`], {
      ...options,
      stdio: "ignore",
      detached: true,
    })
    const timer = setTimeout(() => {
      try {
        process.kill(-child.pid, "SIGKILL")
      } catch {}
    }, seconds * 1000)
    child.on("close", () => {
      clearTimeout(timer)
      const report = fs.existsSync(out) ? JSON.parse(fs.readFileSync(out, "utf8")) : undefined
      fs.rmSync(path.dirname(out), { recursive: true, force: true })
      resolve(verdictOf(report))
    })
  })

export const fromLoad = async ({ sandbox, mutants, configFile, concurrency, testsVariable }) => {
  const queue = mutants.filter((mutant) => mutant.status === "Survived" && coveringFiles(mutant).length > 0)
  const verdicts = new Map()
  let next = 0
  const worker = async () => {
    while (next < queue.length) {
      const mutant = queue[next]
      next += 1
      const files = coveringFiles(mutant)
      const env = {
        ...process.env,
        __STRYKER_ACTIVE_MUTANT__: mutant.id,
        [testsVariable]: JSON.stringify(files),
      }
      const args = [
        path.join(root, "node_modules/vitest/vitest.mjs"),
        "run",
        "--config",
        configFile,
        "--bail",
        "1",
        ...files,
      ]
      const verdict = await runTests(args, { cwd: sandbox, env }, recheckSeconds)
      if (verdict !== undefined) verdicts.set(mutant.id, verdict)
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, queue.length) }, worker))
  return mutants.map((mutant) => (verdicts.has(mutant.id) ? { ...mutant, status: verdicts.get(mutant.id) } : mutant))
}
