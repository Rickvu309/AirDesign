import path from "node:path"
import { fileURLToPath } from "node:url"
import { createVitest } from "vitest/node"

export const runSelectedUnitTests = async (files, maxWorkers, { jsonOutput } = {}) => {
  const selected = new Set(files.map((file) => path.resolve(file)))
  const options = {
    run: true,
    watch: false,
    maxWorkers,
    ...(jsonOutput === undefined ? {} : { reporters: ["default", ["json", { outputFile: jsonOutput }]] }),
  }
  const ctx = await createVitest(options)
  try {
    await ctx.standalone()
    const specs = (await ctx.globTestSpecifications()).filter((spec) => selected.has(spec.moduleId))
    const found = new Set(specs.map((spec) => spec.moduleId))
    const missing = [...selected].filter((file) => !found.has(file))
    if (missing.length > 0) throw new Error(`Vitest cannot find the selected test files: ${missing.join(", ")}`)
    await ctx.runTestSpecifications(specs)
  } finally {
    await ctx.close()
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [maxWorkers, ...rest] = process.argv.slice(2)
  const jsonFlag = rest.find((arg) => arg.startsWith("--json="))
  const files = rest.filter((arg) => !arg.startsWith("--json="))
  await runSelectedUnitTests(files, Number(maxWorkers), { jsonOutput: jsonFlag?.slice("--json=".length) })
}
