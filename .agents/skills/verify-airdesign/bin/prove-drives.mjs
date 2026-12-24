import path from "node:path"
import { importersOf } from "../../../../tooling/gate/reached-script-tests.mjs"
import { importsOf } from "../../../../tooling/gate/related-tests.mjs"
import { journeyFolder, journeyNameOf } from "../../../../tests/journeys/journey-shards.mjs"

const skillPath = ".agents/skills/verify-airdesign/"
const copyPath = "apps/web/src/copy/"
const stateFolder = `${skillPath}look/states/`
const copyShelf = `${skillPath}bin/product-copy.mjs`

const journeyRunner = /^(?:playwright\.journeys\.config\.mts|tests\/journeys\/[^/]+\.(?:ts|mjs))$/
const shelved = /export const \{([^}]+)\} = createRequire\(import\.meta\.url\)\(\s*"([^"]+)"/g
const shelfImport = /import (?:(\* as \w+|\{[^}]+\}) from )?"[^"]*\/product-copy\.mjs"/g

const namesIn = (braces) =>
  braces
    .replace(/[{}]/g, "")
    .split(",")
    .map((name) => name.trim())
    .filter(Boolean)

const shelfTables = (text) => {
  const tables = new Map()
  for (const [, names, file] of text.matchAll(shelved))
    for (const name of namesIn(names))
      tables.set(name.split(":").at(-1).trim(), path.posix.join(path.posix.dirname(copyShelf), file))
  return tables
}

const tablesRead = (text, tables, all) =>
  [...text.matchAll(shelfImport)].flatMap(([, imported]) => {
    if (imported === undefined) return []
    if (imported.startsWith("*")) return all
    return namesIn(imported).flatMap((name) => tables.get(name.split(" as ")[0]) ?? all)
  })

export const driveGraph = ({ files, states, read }) => {
  const known = files.filter((file) => file.startsWith(skillPath) || file.startsWith(copyPath))
  const graph = Object.fromEntries([...importsOf("", known, read)].map(([file, targets]) => [file, [...targets]]))
  if (graph[copyShelf] !== undefined) {
    const all = graph[copyShelf]
    const tables = shelfTables(read(copyShelf))
    for (const [file, targets] of Object.entries(graph))
      if (targets.includes(copyShelf)) targets.push(...tablesRead(read(file), tables, all))
    graph[copyShelf] = []
  }
  for (const { name, journey } of states)
    if (journey !== undefined) graph[`${stateFolder}${name}.mjs`]?.push(`${journeyFolder}${journey}.mjs`)
  return graph
}

const journeyIn = (file) =>
  file.startsWith(journeyFolder) ? journeyNameOf(file.slice(journeyFolder.length)) : undefined

const more = (files) => (files.length > 1 ? `${files[0]} and ${String(files.length - 1)} more` : files[0])

const causes = (changed, drives, reaches) => more(changed.filter((file) => reaches([file], drives).length > 0))

const journeysReached = (changed, drives) =>
  importersOf(drives, changed)
    .filter((file) => file in drives)
    .flatMap((file) => journeyIn(file) ?? [])
    .sort()

export const journeyStep = (changed, drives) => {
  const runner = changed.find((file) => journeyRunner.test(file))
  const journeys = journeysReached(runner === undefined ? changed : Object.keys(drives), drives)
  if (journeys.length === 0) return undefined
  return { kind: "journeys", journeys, because: `${runner ?? causes(changed, drives, journeysReached)} changed` }
}

export const statesReached = (changed, drives) =>
  importersOf(drives, changed)
    .filter((file) => file.startsWith(stateFolder))
    .map((file) => path.posix.basename(file, ".mjs"))

export const statesCause = (changed, drives) => causes(changed, drives, statesReached)

export const journeysRerun = (failed) =>
  failed.length === 0
    ? undefined
    : `JOURNEYS_CHANGED='${JSON.stringify(failed.map((test) => test.title))}' pnpm test:journeys`
