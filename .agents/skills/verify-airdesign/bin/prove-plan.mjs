import path from "node:path"
import { importersOf, scriptTestsReached } from "../../../../tooling/gate/reached-script-tests.mjs"
import { journeyStep, statesCause, statesReached } from "./prove-drives.mjs"
import { suitesFor } from "./suites.mjs"

const skillPath = ".agents/skills/verify-airdesign/"
const code = /\.(ts|tsx|mts|mjs|js)$/
const testFile = (file) => /\.(test|spec)\.[a-z]+$/.test(file)
export const repeatLimit = 6

const readOutsideGraph = (file) =>
  file === "vitest.config.mts" ||
  file === "pnpm-lock.yaml" ||
  file === "tooling/test-selection/unit-test-files.mjs" ||
  path.basename(file) === "package.json" ||
  (/\.(json|sql)$/.test(file) && /^(apps|packages|tests)\//.test(file))

const unitSource = (file) =>
  code.test(file) &&
  (/^(apps|packages)\/[^/]+\/(src|worker)\//.test(file) ||
    file.startsWith(skillPath) ||
    (file.startsWith("tests/") && !file.startsWith("tests/browser/") && !file.startsWith("tests/journeys/")))

const appCode = (file) => file.startsWith("apps/web/src/") && !testFile(file)

const everyState = "every state"

const shared = (file) =>
  file.startsWith("packages/theme/") || file.startsWith("apps/web/src/components/") || file === "apps/web/src/index.css"

const areasOf = (file, copy, seen = new Set()) => {
  if (shared(file)) return [everyState]
  if (file.startsWith("packages/render/") || /^apps\/web\/src\/[^/]+$/.test(file)) return ["editor"]
  if (file.startsWith("apps/web/src/copy/")) {
    if (seen.has(file)) return []
    seen.add(file)
    return (copy[file] ?? []).flatMap((reader) => areasOf(reader, copy, seen))
  }
  const area = file.match(/^apps\/web\/src\/([^/]+)\//)?.[1]
  return area === undefined ? [] : [area]
}

const lookAreas = (changed, copy) =>
  new Set(changed.filter((file) => !testFile(file)).flatMap((file) => areasOf(file, copy)))

const unitStep = (changed) => {
  const outside = changed.filter(readOutsideGraph)
  if (outside.length > 0)
    return {
      kind: "unit-tests",
      files: outside,
      tests: "all",
      because: `${outside[0]} is read outside the import graph`,
    }
  const sources = changed.filter(unitSource)
  if (sources.length === 0) return undefined
  return { kind: "unit-tests", files: sources, tests: "related", because: `${String(sources.length)} changed sources` }
}

const toolingStep = (changed, scripts, reads) => {
  const { files, causes } = scriptTestsReached(changed, scripts, reads)
  if (files.length === 0) return undefined
  return { kind: "script-tests", files, because: `${causes.join(", ")} changed` }
}

const specsStep = (changed, moved, replays) => {
  const touched = changed.flatMap((file) => file.match(/^specs\/([^/]+)\//)?.[1] ?? [])
  const topics = [...new Set([...moved, ...touched])].sort()
  if (topics.length === 0) return undefined
  const files = [...new Set(replays.filter(({ name }) => topics.includes(name)).flatMap(({ by }) => by))].sort()
  const why = moved.length > 0 ? `covered code moved for ${moved.join(", ")}` : `specs changed: ${touched.join(", ")}`
  return { kind: "model-check", topics, replays: files, because: why }
}

const browserStep = (changed, browser, limit) => {
  const touched = changed.filter((file) => /^tests\/browser\/[^/]+\.(ts|mts)$/.test(file))
  const specs = importersOf(browser, touched).filter((file) => file.endsWith(".spec.ts"))
  if (specs.length === 0) return undefined
  const repeat = specs.length > repeatLimit ? 1 : 5
  const workers = repeat === 1 ? limit : 1
  const because =
    repeat === 1
      ? `${String(specs.length)} specs import the changed files, more than ${String(repeatLimit)}, so each runs once`
      : `${touched.join(", ")} changed`
  return { kind: "browser-tests", specs, repeat, workers, cpu: `${String(200 * workers)}%`, because }
}

const lookStep = (changed, screens, states, copy, drives) => {
  const areas = lookAreas(changed, copy)
  const reached = statesReached(changed, drives)
  const picked = states
    .filter(
      (state) =>
        areas.has(everyState) || reached.includes(state.name) || (state.design && areas.has(screens[state.design])),
    )
    .map((state) => state.name)
    .sort()
  if (picked.length === 0) return undefined
  const because = areas.has(everyState)
    ? "touched the theme or a shared component, which any page can show"
    : [
        ...(areas.size > 0 ? [`touched ${[...areas].sort().join(", ")}`] : []),
        ...(reached.length > 0 ? [`changed ${statesCause(changed, drives)}`] : []),
      ].join("; ")
  return { kind: "look", states: picked, because }
}

const benchStep = (changed) => {
  const touched = changed.filter(
    (file) => /^(packages\/render|apps\/web\/src\/editor)\//.test(file) && code.test(file) && !testFile(file),
  )
  if (touched.length === 0) return undefined
  return { kind: "bench", because: `${touched[0]} changed` }
}

export const proofPlan = ({
  base,
  head,
  changed,
  moved = [],
  screens = {},
  states = [],
  replays = [],
  scripts = {},
  reads = {},
  browser = {},
  browserWorkers = 1,
  drives = {},
  copy = {},
  rules = [],
}) => {
  const browserRun = browserStep(changed, browser, browserWorkers)
  const note =
    browserRun === undefined && changed.some(appCode)
      ? { kind: "note", text: "App code a person sees changed and no browser spec did. Write the failing spec first." }
      : undefined
  const steps = [
    unitStep(changed),
    toolingStep(changed, scripts, reads),
    specsStep(changed, moved, replays),
    browserRun,
    note,
    journeyStep(changed, drives),
    lookStep(changed, screens, states, copy, drives),
    benchStep(changed),
  ].filter(Boolean)
  return { base, head, changed, steps, ciAlso: suitesFor(changed, rules).map((suite) => suite.name) }
}
