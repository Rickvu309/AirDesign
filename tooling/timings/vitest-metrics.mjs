import fs from "node:fs"
import path from "node:path"
import { measuredSeconds } from "./spec-seconds.mjs"

export const unitSecondsResult = "test-results/unit-seconds.json"

export const resultFile = (root) => path.join(root, "node_modules/.cache/vitest-metrics.json")

export const isFault = (test) => {
  const result = test.result()
  if (result.state === "skipped" || result.state === "pending") return true
  if (test.options?.fails === true) return true
  if (result.state !== "passed") return false
  const assertions = test.meta().assertions
  return assertions === 0 || assertions === undefined
}

export const countRun = (modules) => {
  let tests = 0
  let faults = 0
  for (const mod of modules) {
    for (const test of mod.children.allTests()) {
      tests += 1
      if (isFault(test)) faults += 1
    }
  }
  return { tests, faults }
}

export const writeRun = (root, count) => {
  const file = process.env.AIRDESIGN_VITEST_METRICS ?? resultFile(root)
  fs.mkdirSync(path.dirname(file), { recursive: true })
  fs.writeFileSync(file, `${JSON.stringify(count)}\n`)
}

export const readRun = (root) => {
  const file = resultFile(root)
  if (!fs.existsSync(file)) throw new Error("Vitest has not reported yet. Run pnpm test:unit, then run this again.")
  const parsed = JSON.parse(fs.readFileSync(file, "utf8"))
  if (typeof parsed.tests !== "number" || typeof parsed.faults !== "number") {
    throw new Error("Vitest's result is missing tests or faults.")
  }
  return parsed
}

export const moduleSeconds = (mod) => {
  const {
    environmentSetupDuration = 0,
    prepareDuration = 0,
    collectDuration = 0,
    setupDuration = 0,
    duration = 0,
  } = mod.diagnostic()
  return environmentSetupDuration + prepareDuration + collectDuration + setupDuration + duration
}

const writeUnitSeconds = (root, modules) => {
  const tests = modules.map((mod) => ({
    file: path.relative(root, mod.moduleId),
    status: mod.state(),
    expectedStatus: "passed",
    duration: moduleSeconds(mod),
  }))
  const scheduled = new Map(tests.map(({ file }) => [file, 1]))
  fs.mkdirSync(path.join(root, path.dirname(unitSecondsResult)), { recursive: true })
  fs.writeFileSync(path.join(root, unitSecondsResult), `${JSON.stringify(measuredSeconds({ scheduled, tests }))}\n`)
}

export default class VitestMetrics {
  onInit(ctx) {
    this.root = ctx.config.root
  }

  onTestRunEnd(modules, errors = [], reason) {
    writeRun(this.root, countRun(modules))
    try {
      writeUnitSeconds(this.root, modules)
    } catch (error) {
      console.error(`unit seconds not measured: ${error.message}`)
    }
    try {
      const tests = modules.map((mod) => ({
        file: path.relative(this.root, mod.moduleId),
        status: mod.state(),
        duration: mod.diagnostic().duration,
        failures: [...mod.children.allTests()]
          .filter((test) => test.result().state === "failed")
          .map((test) => test.fullName),
      }))
      const complete =
        errors.length === 0 &&
        reason !== "interrupted" &&
        tests.every((test) => ["passed", "failed", "skipped"].includes(test.status))
      fs.mkdirSync(path.join(this.root, "test-results"), { recursive: true })
      fs.writeFileSync(
        path.join(this.root, "test-results/affected-unit-results.json"),
        `${JSON.stringify({ complete, tests })}\n`,
      )
    } catch (error) {
      console.error(`affected unit results incomplete: ${error.message}`)
    }
  }
}
