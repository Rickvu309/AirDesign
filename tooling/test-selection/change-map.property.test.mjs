import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import fc from "fast-check"
import { changeMap, readChangeGraph } from "./change-map.mjs"
import { testsFor } from "../../scripts/gate.mjs"
import { worktreeFiles } from "../../scripts/git-files.mjs"
import { propertyParameters } from "../../scripts/property-seed.mjs"
import { unitTestFiles, unitTestsIn } from "./unit-test-files.mjs"

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..")
const graph = readChangeGraph(root)
const tests = unitTestFiles(root)
const files = new Set(worktreeFiles(root))
const code = /\.(mjs|js|cjs|ts|tsx|mts)$/
const specifier = /(?:from|import)\s*\(?\s*["'`]([^"'`]+)["'`]/g
const dirs = new Map(graph.packages.map(({ name, dir }) => [name, dir]))
const aliases = new Map([
  ["@airdesign/catalog/testing", "packages/catalog/src/testing/icon-corpus.ts"],
  ["@airdesign/agent/testing/evals", "packages/agent/src/testing/evals.ts"],
])

const asFile = (stem) =>
  [
    stem,
    ...["", ".ts", ".tsx", ".mjs", ".js", ".mts", "/index.ts", "/index.mjs"].map(
      (end) => stem.replace(/\.(js|mjs)$/, "") + end,
    ),
  ].find((name) => files.has(name))

const resolved = (from, wanted) => {
  if (aliases.has(wanted)) return aliases.get(wanted)
  if (wanted.startsWith("./") || wanted.startsWith("../"))
    return asFile(path.posix.join(path.posix.dirname(from), wanted))
  if (wanted.startsWith("@/")) return asFile(`apps/web/src/${wanted.slice(2)}`)
  const [scope, name, ...rest] = wanted.split("/")
  const dir = dirs.get(`${scope}/${name}`) ?? dirs.get(scope)
  if (dir === undefined) return undefined
  const sub = dirs.has(`${scope}/${name}`) ? rest : [name, ...rest].filter(Boolean)
  return asFile(`${dir}/src/${sub.length === 0 ? "index" : sub.join("/")}`)
}

const importers = new Map()
for (const file of files) {
  if (!code.test(file) || file.includes("/node_modules/") || file.includes("/dist/")) continue
  const source = fs.readFileSync(path.join(root, file), "utf8")
  for (const [, wanted] of source.matchAll(specifier)) {
    const target = resolved(file, wanted)
    if (target !== undefined && target !== file) importers.set(target, [...(importers.get(target) ?? []), file])
  }
}

const testSet = new Set(tests)
const testsReaching = (file) => {
  const reached = new Set([file])
  const queue = [file]
  while (queue.length > 0)
    for (const next of importers.get(queue.pop()) ?? [])
      if (!reached.has(next)) {
        reached.add(next)
        queue.push(next)
      }
  return [...reached].filter((each) => testSet.has(each))
}

const changeable = [...files].filter(
  (file) => code.test(file) && /^(apps|packages|tests|tooling)\//.test(file) && !file.includes("/node_modules/"),
)

fc.assert(
  fc.property(fc.constantFrom(...changeable), (file) => {
    const { unitTests } = changeMap([file], graph)
    const reaching = testsReaching(file)
    const selected = new Set(unitTestsIn(unitTests, reaching))
    const missed = reaching.filter((test) => !selected.has(test))
    if (missed.length > 0) throw new Error(`a change to ${file} misses ${missed.join(", ")}, which import it`)
  }),
  propertyParameters({
    env: process.env,
    parameters: { numRuns: 400 },
    file: fileURLToPath(import.meta.url),
    test: "selects every unit test whose imports reach a changed file",
    index: 0,
  }),
)

const stem = (file) => file.replace(/(?:\.test)?\.[cm]?[jt]sx?$/, "")
const owned = changeable
  .filter((file) => !/\.test\./.test(file))
  .flatMap((file) => tests.filter((test) => stem(test) === stem(file)).map((own) => ({ file, own })))

fc.assert(
  fc.property(
    fc.constantFrom(...owned),
    fc.option(fc.double({ min: 0, max: 500, noNaN: true })),
    fc.subarray(tests, { maxLength: 40 }),
    ({ file, own }, recorded, related) => {
      const map = changeMap([file], graph)
      const seconds = recorded === null ? {} : { [own]: recorded }
      const { files } = testsFor({ map, related, inventory: tests, changed: [file], seconds })
      if (!files.includes(own)) throw new Error(`the gate left out ${own}, the own test of ${file}`)
    },
  ),
  propertyParameters({
    env: process.env,
    parameters: { numRuns: 300 },
    file: fileURLToPath(import.meta.url),
    test: "always runs the changed file's own test",
    index: 1,
  }),
)

const entryOf = new Map(graph.packages.map(({ name, dir }) => [name, asFile(`${dir}/src/index`)]))
const shipped = graph.packages.flatMap(({ name, dir }) => {
  const { files: ships = [] } = JSON.parse(fs.readFileSync(path.join(root, dir, "package.json"), "utf8"))
  return [...files]
    .filter((file) => !code.test(file) && file.startsWith(`${dir}/`))
    .filter((file) =>
      ships.some((entry) => entry !== "dist" && path.posix.matchesGlob(file.slice(dir.length + 1), `${entry}{,/**}`)),
    )
    .map((file) => ({ file, entry: entryOf.get(name) }))
    .filter(({ entry }) => entry !== undefined)
})

fc.assert(
  fc.property(fc.constantFrom(...shipped), ({ file, entry }) => {
    const { unitTests } = changeMap([file], graph)
    const reaching = testsReaching(entry)
    const selected = new Set(unitTestsIn(unitTests, reaching))
    const missed = reaching.filter((test) => !selected.has(test))
    if (missed.length > 0)
      throw new Error(`a change to ${file}, which its package reads as it runs, misses ${missed.join(", ")}`)
  }),
  propertyParameters({
    env: process.env,
    parameters: { numRuns: 100 },
    file: fileURLToPath(import.meta.url),
    test: "selects every unit test that imports the package a changed shipped file belongs to",
    index: 2,
  }),
)
