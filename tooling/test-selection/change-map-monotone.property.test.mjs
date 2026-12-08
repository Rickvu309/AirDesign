import path from "node:path"
import { fileURLToPath } from "node:url"
import fc from "fast-check"
import { changeMap, ciParts, readChangeGraph } from "./change-map.mjs"
import { worktreeFiles } from "../../scripts/git-files.mjs"
import { propertyParameters } from "../../scripts/property-seed.mjs"
import { unitTestFiles, unitTestsIn } from "./unit-test-files.mjs"

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..")
const graph = readChangeGraph(root)
const tests = unitTestFiles(root)
const files = worktreeFiles(root)

const within = (small, big) => big === "all" || (small !== "all" && small.every((each) => big.includes(each)))

const shortfalls = (small, big) => {
  const bigTests = new Set(unitTestsIn(big.unitTests, tests))
  return [
    ...ciParts.filter((part) => small.parts[part] && !big.parts[part]).map((part) => `part ${part}`),
    ...unitTestsIn(small.unitTests, tests)
      .filter((test) => !bigTests.has(test))
      .map((test) => `unit test ${test}`),
    ...["browserSpecs", "journeyNames", "modelSpecs", "packages", "readers"]
      .filter((key) => !within(small[key], big[key]))
      .map((key) => `${key} ${JSON.stringify(small[key])} beyond ${JSON.stringify(big[key])}`),
  ]
}

const someFiles = fc.uniqueArray(fc.constantFrom(...files), { minLength: 1, maxLength: 4 })

fc.assert(
  fc.property(someFiles, someFiles, (first, second) => {
    const alone = changeMap(first, graph)
    const together = changeMap([...first, ...second.filter((file) => !first.includes(file))], graph)
    const missing = shortfalls(alone, together)
    if (missing.length > 0)
      throw new Error(`adding ${second.join(", ")} to ${first.join(", ")} drops ${missing.join("; ")}`)
  }),
  propertyParameters({
    env: process.env,
    parameters: { numRuns: 150 },
    file: fileURLToPath(import.meta.url),
    test: "a larger change selects everything a smaller one does",
    index: 0,
  }),
)
