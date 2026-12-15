import { readdirSync, readFileSync } from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"

await import("../../apps/api/src/source-hooks.ts")
const testing = await import("@airdesign/taste/testing")
const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..")

export const goldFolder = "packages/taste/gold"

const allUnits = testing.units()
const byId = new Map(allUnits.map((unit) => [unit.id, unit]))
const allLooks = testing.looks()
const lookById = new Map(allLooks.map((look) => [look.id, look]))

export const units = () => allUnits.map(({ id, kind }) => ({ id, kind }))

export const looks = (unit) =>
  testing
    .samplesOf(byId.get(unit.id))
    .flatMap((sample) => allLooks.map(({ id }) => (sample === undefined ? { id } : { id, case: sample })))

export function draw(unit, look) {
  const found = byId.get(unit.id)
  if (found === undefined) throw new Error(`${unit.id} is no unit; run pnpm skiair list`)
  const chosen = lookById.get(look.id)
  if (chosen === undefined) throw new Error(`${look.id} is no look; run pnpm skiair list`)
  return testing.drawUnit(found, chosen, look.case)
}

export const goldPath = (unit) => `${goldFolder}/${unit.id}.gold.json`

const taste = "packages/taste/"
const src = `${taste}src/`
const everything = undefined
const notDrawn = /\.(test|spec)\.(ts|tsx|mjs|js)$|\.md$|(^|\/)(pack\.yml|README\.md)$/

const doors = new Set([src + "index.ts", src + "testing/index.ts"])

const registries = new Set(
  [
    "testing/units.ts",
    "catalog/block-list.ts",
    "parts/index.ts",
    "parts/list.ts",
    "testing/part-samples/index.ts",
    ...readdirSync(path.join(repo, src, "catalog/by-need"))
      .filter((file) => file.endsWith(".ts") && !notDrawn.test(file))
      .map((file) => `catalog/by-need/${file}`),
  ].map((file) => src + file),
)

const dataBlock = /^packages\/taste\/src\/blocks\/[^/]+\/[^/]+\/block\.json$/

const sourceFiles = (folder) =>
  readdirSync(path.join(repo, folder), { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith(".ts") && !notDrawn.test(entry.name))
    .map((entry) => path.relative(repo, path.join(entry.parentPath, entry.name)))

let graph
function importers() {
  if (graph !== undefined) return graph
  graph = new Map()
  for (const file of sourceFiles(src))
    for (const [, spec] of readFileSync(path.join(repo, file), "utf8").matchAll(
      /(?:from|import)\s*\(?\s*"(\.[^"]+)"/g,
    )) {
      const target = path.join(path.dirname(file), spec.replace(/\.js$/, ".ts"))
      graph.set(target, [...(graph.get(target) ?? []), file])
    }
  return graph
}

let owned
function unitsOfFile() {
  if (owned !== undefined) return owned
  owned = new Map()
  for (const file of sourceFiles(`${src}blocks`))
    for (const [, name] of readFileSync(path.join(repo, file), "utf8").matchAll(/defineBlock\(\{\s*name: "([^"]+)"/g))
      if (byId.has(`block/${name}`)) owned.set(file, [...(owned.get(file) ?? []), `block/${name}`])
  for (const entry of readdirSync(path.join(repo, `${src}blocks`), { recursive: true, withFileTypes: true })) {
    const file = path.relative(repo, path.join(entry.parentPath, entry.name))
    if (!entry.isFile() || !dataBlock.test(file)) continue
    const { definition } = JSON.parse(readFileSync(path.join(repo, file), "utf8"))
    if (byId.has(`block/${definition}`)) owned.set(file, [`block/${definition}`])
  }
  const starts = allUnits.filter(({ kind }) => kind === "start").map(({ id }) => id)
  for (const file of ["start-content.ts", "start-rules.ts", "placement-rules.ts"]) owned.set(src + file, starts)
  for (const { kind, name } of allUnits)
    if (kind === "part") {
      owned.set(`${src}parts/${name}/part.ts`, [`part/${name}`])
      owned.set(`${src}testing/part-samples/${name}.ts`, [`part/${name}`])
    }
  return owned
}

const houseLook = "consulting.wide"
let uses
const usesOf = () => (uses ??= testing.unitUses(allLooks.filter(({ id }) => id === houseLook)))

const placing = (parts) =>
  [...usesOf().parts].filter(([, placed]) => parts.some((part) => placed.has(part))).map(([id]) => id)

function sourceReach(file) {
  const reached = new Set()
  const seen = new Set([file])
  const queue = [file]
  while (queue.length > 0) {
    const at = queue.shift()
    if (doors.has(at)) continue
    const own = unitsOfFile().get(at) ?? []
    if (registries.has(at) && own.length === 0) return everything
    for (const id of own) reached.add(id)
    if (own.some((id) => id.startsWith("block/")))
      for (const id of unitsOfFile().get(`${src}start-content.ts`)) reached.add(id)
    for (const next of importers().get(at) ?? [])
      if (!seen.has(next) && !(registries.has(next) && own.length > 0)) {
        seen.add(next)
        queue.push(next)
      }
  }
  const parts = [...reached].filter((id) => id.startsWith("part/")).map((id) => id.slice("part/".length))
  const blocks = [...reached].filter((id) => id.startsWith("block/")).map((id) => id.slice("block/".length))
  const sampled = Object.entries(testing.blockUses)
    .filter(([, use]) => blocks.includes(use.block))
    .map(([part]) => `part/${part}`)
  return [...new Set([...reached, ...sampled, ...(parts.length === 0 ? [] : placing(parts))])]
}

const drawsAll = [
  "packages/doom/src/",
  "tooling/skiair/",
  "skiair.config.mjs",
  "apps/api/src/source-hooks.ts",
  src + "testing/index.ts",
]

function reachOne(file) {
  if (notDrawn.test(file)) return []
  if (drawsAll.some((each) => file.startsWith(each))) return everything
  if (!file.startsWith(taste) || file.startsWith(`${taste}gold/`)) return []
  if (file.startsWith(src))
    return file.endsWith(".ts") || file.endsWith(".json") || dataBlock.test(file) ? sourceReach(file) : everything
  const kit = /^packages\/taste\/files\/procedures\/kit\/([^/]+)\.json$/.exec(file)
  if (kit !== null) return [`kit/${kit[1]}`]
  const variables = testing.variablesOfFile(file)
  if (variables !== undefined) return variables.flatMap((name) => [...(usesOf().variables.get(name) ?? [])])
  const drawnFiles = ["variables/", "procedures/choose-style/", "procedures/kit/", "abbreviations.json"]
  if (drawnFiles.some((each) => file.startsWith(`${taste}files/${each}`))) return everything
  return file.startsWith(`${taste}files/`) ? [] : everything
}

export function reach(files) {
  const all = new Set()
  for (const file of files) {
    const one = reachOne(file)
    if (one === everything) return everything
    for (const id of one) all.add(id)
  }
  return [...all].sort()
}

export default { units, looks, draw, goldPath, reach }
