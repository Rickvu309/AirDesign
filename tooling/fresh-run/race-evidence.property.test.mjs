import { fileURLToPath } from "node:url"
import fc from "fast-check"
import { browserStep, outsideTheDiff } from "./fresh-run.mjs"
import { judgeCheck } from "../../scripts/land-check.mjs"
import { propertyParameters } from "../../scripts/property-seed.mjs"

const parameters = (test, index, numRuns) =>
  propertyParameters({ env: process.env, parameters: { numRuns }, file: fileURLToPath(import.meta.url), test, index })

const testFiles = ["apps/api/src/a.test.ts", "packages/doom/src/b.test.ts", "packages/taste/src/c.test.ts"]
const otherFiles = ["apps/web/src/editor/save.ts", "packages/doom/src/model/layout.ts"]

const gateFailure = fc
  .record({
    failed: fc.uniqueArray(
      fc.record({ file: fc.constantFrom(...testFiles), name: fc.constantFrom("keeps one", "drops none") }),
      { minLength: 1, maxLength: 4, selector: ({ file, name }) => `${file} ${name}` },
    ),
    alone: fc.dictionary(fc.constantFrom(...testFiles), fc.constantFrom(0, 1)),
    changed: fc.subarray([...testFiles, ...otherFiles]),
    refused: fc.subarray(testFiles),
    otherStep: fc.option(fc.constantFrom("lint", "script-tests", "typecheck"), { nil: undefined }),
  })
  .map((drawn) => ({ ...drawn, alone: Object.fromEntries(testFiles.map((file) => [file, drawn.alone[file] ?? 0])) }))

await fc.assert(
  fc.asyncProperty(gateFailure, async ({ failed, alone, changed, refused, otherStep }) => {
    const output = [
      ...failed.map(({ file, name }) => ` FAIL  ${file} > ${name}`),
      `failed: unit-tests${otherStep === undefined ? "" : `, ${otherStep}`}`,
    ].join("\n")
    const recorded = []
    const verdict = await judgeCheck({
      status: 1,
      output,
      changed,
      rerun: async (file) => ({ status: alone[file], output: "" }),
      record: async ({ test }) => {
        if (refused.includes(test.file)) return { why: "issues are closed" }
        recorded.push(test)
        return { url: `https://github.com/o/r/issues/${testFiles.indexOf(test.file)}` }
      },
      say: () => {},
    })
    const files = [...new Set(failed.map(({ file }) => file))]
    const race = otherStep === undefined && files.every((file) => alone[file] === 0 && !changed.includes(file))
    const raced = race && files.every((file) => !refused.includes(file))
    if (verdict.passed !== raced)
      throw new Error(`${verdict.passed ? "passed" : "stopped"} a gate whose races are ${raced}: ${verdict.how}`)
    if (verdict.passed && recorded.length !== failed.length)
      throw new Error(`passed with ${recorded.length} of ${failed.length} failed tests recorded as races`)
  }),
  parameters(
    "passes a failed gate only when every failed test passed alone, is outside the branch and is recorded",
    0,
    300,
  ),
)

const helpers = ["h0", "h1", "h2", "h3", "h4"].map((name) => `tests/browser/${name}.ts`)
const specs = ["s0", "s1", "s2"].map((name) => `tests/browser/${name}.spec.ts`)
const harness = [...helpers, ...specs]
const ignored = ["apps/web/src/editor/save.ts", "tests/browser/spec-seconds.json", "tests/browser/h0.rule.md"]

const browserFailure = fc.record({
  imports: fc.record(Object.fromEntries(harness.map((file) => [file, fc.subarray(helpers, { maxLength: 3 })]))),
  failed: fc.uniqueArray(fc.constantFrom(...specs), { minLength: 1, maxLength: 3 }),
  changed: fc.subarray([...harness, ...ignored, "playwright.config.ts"]),
})

const reach = (from, imports) => {
  const seen = new Set([from])
  const queue = [from]
  while (queue.length > 0)
    for (const next of imports[queue.pop()])
      if (!seen.has(next)) {
        seen.add(next)
        queue.push(next)
      }
  return seen
}

fc.assert(
  fc.property(browserFailure, ({ imports, failed, changed }) => {
    const sources = Object.fromEntries(
      harness.map((file) => [
        file,
        imports[file].map((target, index) => `import x${index} from "./${target.split("/").at(-1)}"`).join("\n"),
      ]),
    )
    const log = [
      ...failed.map((spec, index) => `  ${index + 1}) ${spec}:10:5 › opens a deck`),
      `failed: ${browserStep}`,
    ]
    const verdict = outsideTheDiff({
      jobs: [{ name: "browser (1/4)", log: log.join("\n") }],
      files: changed,
      read: (file) => sources[file],
    })
    const owned =
      changed.includes("playwright.config.ts") ||
      failed.some((spec) => changed.some((file) => file.endsWith(".ts") && reach(spec, imports).has(file)))
    if (verdict.outside === owned)
      throw new Error(`called a failure ${verdict.outside ? "outside" : "inside"} the diff: ${verdict.why}`)
  }),
  parameters(
    "calls a browser failure outside the diff exactly when no changed file is one the failed spec runs",
    1,
    300,
  ),
)
