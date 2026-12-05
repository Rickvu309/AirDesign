import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { journeyFolder, journeyNameOf } from "../tests/journeys/journey-shards.mjs"
import { browserJobs, browserReach, browserSpec, designScans, inBrowser } from "./browser-change-map.mjs"
import { readersOf, testReads } from "./test-reads.mjs"
import { readSpecSeconds, weightedShares } from "./spec-seconds.mjs"
import { replays } from "./spec-replays.mjs"
import { readUnitSeconds, unitTestFiles, unitTestsIn } from "./unit-test-files.mjs"
import { worktreeFiles } from "./git-files.mjs"

export const ciParts = ["source", "scripts", "design", "browser", "journeys", "pdf", "model-check"]

const runsEverything = [
  /(^|\/)package\.json$/,
  /^pnpm-(lock|workspace)\.yaml$/,
  /^\.node-version$/,
  /^\.npmrc$/,
  /^tsconfig(\.base)?\.json$/,
  /^\.github\//,
  /^scripts\/(check|check-steps|change-map|browser-change-map|spec-seconds)\.mjs$/,
]

const pdfSpecs = [
  "tests/browser/export-pdf.spec.ts",
  "tests/browser/path-parity.spec.ts",
  "tests/browser/editor-logo.spec.ts",
  "tests/browser/editor-tech-icons.spec.ts",
]

const sharedTestSetup = ["vitest.config.mts"]

const inert = [/^\.claude\//]

const readByChecks = [/\.md$/, /^metrics\.json$/, /^scripts\/spec-sync\.mjs$/]

const sourceOnly = [/^\.gitignore$/, /^\.oxfmtrc\.json$/, /^\.railway\//]

const servedBy = {
  web: ["browser", "design", "journeys"],
  "@airdesign/api": ["browser", "design", "journeys"],
  "@airdesign/site": ["browser", "scripts"],
}

const code = /\.(mjs|js|cjs|ts|tsx|mts)$/
const testFile = /\.test\.(ts|tsx|mjs|mts)$/
const testOrSpec = /\.(test|spec)\.(ts|tsx|mjs|mts)$/
const scriptTest = /^scripts\/[^/]+\.test\.mjs$/
const unitNode = (dir) => `unit:${dir}/`
const goneNode = (file) => `gone:${file.replace(/\.(mjs|js|cjs|ts|tsx|mts)$/, "").replace(/\/index$/, "")}`

const partsOfFile = (file) => {
  if (file.startsWith("unit:")) return [file]
  if (file.startsWith("gone:")) return []
  if (file === "playwright.config.ts") return ["browser", "design"]
  if (file === "playwright.journeys.config.mts") return ["journeys"]
  if (file.startsWith("tests/journeys/") || file.startsWith(journeyFolder)) return ["journeys"]
  if (designScans.includes(file)) return ["design"]
  if (browserSpec(file)) return ["browser"]
  if (inBrowser(file)) return ["browser", "design"]
  if (file.startsWith("tests/")) return [unitNode("tests")]
  if (file === "scripts/check-specs.mjs") return ["scripts", "model-check"]
  if (file.startsWith("scripts/") || file.startsWith("tooling/")) return ["scripts"]
  if (file.startsWith(".agents/skills/")) return [unitNode(".agents/skills")]
  return []
}

const partsOfPackage = (pkg) =>
  pkg.dir.startsWith("tooling/boundary-fixtures/") ? ["scripts"] : [unitNode(pkg.dir), ...(servedBy[pkg.name] ?? [])]

const ownerOf = (file, packages) =>
  packages.filter((pkg) => file.startsWith(`${pkg.dir}/`)).sort((a, b) => b.dir.length - a.dir.length)[0]

const nodeOf = (file, packages) => {
  const owner = ownerOf(file, packages)
  if (!owner) return file
  return testFile.test(file) ? unitNode(owner.dir) : owner.name
}

const walk = (start, next) => {
  const reached = new Set([start])
  const queue = [start]
  while (queue.length > 0)
    for (const node of next(queue.pop()))
      if (!reached.has(node)) {
        reached.add(node)
        queue.push(node)
      }
  return reached
}

const importersOf = (graph) => {
  const importers = new Map()
  const add = (target, from) => importers.set(target, [...(importers.get(target) ?? []), from])
  for (const [from, targets] of Object.entries(graph.imports)) for (const target of targets) add(target, from)
  for (const pkg of graph.packages) for (const dep of pkg.deps) add(dep, pkg.name)
  return importers
}

const setupFiles = (graph) =>
  new Set(
    sharedTestSetup.flatMap((entry) => [
      ...walk(entry, (node) => (graph.imports[node] ?? []).filter((target) => target.includes("/"))),
    ]),
  )

const runEverything = (because, readers = []) => ({
  everything: true,
  because,
  parts: Object.fromEntries(ciParts.map((part) => [part, true])),
  unitTests: "all",
  readers,
  packages: "all",
  browserSpecs: "all",
  journeyNames: "all",
  modelSpecs: "all",
})

export const changeMap = (changed, graph, { full = false } = {}) => {
  if (full) return runEverything("--full runs every part")
  if (changed === null) return runEverything("the diff could not be read")
  const readers = [
    ...new Set(
      changed
        .filter((file) => !inert.some((pattern) => pattern.test(file)))
        .flatMap((file) => readersOf(graph.reads ?? {}, file))
        .filter((reader) => !scriptTest.test(reader)),
    ),
  ].sort()
  const importers = importersOf(graph)
  const byName = new Map(graph.packages.map((pkg) => [pkg.name, pkg]))
  const setup = setupFiles(graph)
  const browser = browserReach(graph, walk)
  const selected = new Set()
  const knownJourneys = new Set(graph.journeyNames)
  const selectedJourneys = new Set()
  let canNarrowJourneys = true
  let canNarrowBrowser = true
  const parts = new Map()
  const packages = new Set()
  const models = new Set()
  let allModels = false
  const coveringSpecs = (file) =>
    Object.entries(graph.specCovers ?? {})
      .filter(([, cover]) => cover.files.includes(file))
      .map(([spec, cover]) => [spec, cover.replays])
  const turnOn = (part, file) => parts.has(part) || parts.set(part, file)
  for (const file of changed) {
    if (inert.some((pattern) => pattern.test(file))) continue
    if (runsEverything.some((pattern) => pattern.test(file)))
      return runEverything(`${file} changes how every part runs`, readers)
    if (setup.has(file)) return runEverything(`${file} is shared test setup`, readers)
    turnOn("source", file)
    for (const reader of readersOf(graph.reads ?? {}, file))
      turnOn(scriptTest.test(reader) ? "scripts" : `unit:${reader}`, file)
    const gone = goneNode(file)
    if (pdfSpecs.includes(file) || file === "scripts/pdf-check.mjs" || file === "scripts/pdf-sample.mjs")
      turnOn("pdf", file)
    if (readByChecks.some((pattern) => pattern.test(file))) {
      turnOn("scripts", file)
      continue
    }
    if (sourceOnly.some((pattern) => pattern.test(file))) continue
    if (file.startsWith("specs/")) {
      const topic = file.split("/")[1]
      if (file.split("/").length > 2 && topic in (graph.specCovers ?? {})) models.add(topic)
      else allModels = true
      turnOn("model-check", file)
      turnOn(unitNode("tests"), file)
      continue
    }
    for (const [spec, replayFiles] of coveringSpecs(file)) {
      models.add(spec)
      turnOn("model-check", file)
      for (const replay of replayFiles) {
        const owner = ownerOf(replay, graph.packages)
        turnOn(owner ? unitNode(owner.dir) : unitNode(replay.split("/")[0]), file)
      }
    }
    if (file === "scripts/check-specs.mjs") allModels = true
    const shared = browser.setup.has(file) || browser.setup.has(gone)
    const specs = [...browser.specs].filter(([, needs]) => needs.has(file) || needs.has(gone)).map(([spec]) => spec)
    if (shared || specs.some((spec) => pdfSpecs.includes(spec))) turnOn("pdf", file)
    const narrowed = inBrowser(file) && !shared && specs.length > 0
    canNarrowBrowser &&= narrowed
    if (shared) {
      turnOn("browser", file)
      turnOn("design", file)
    }
    for (const spec of specs) {
      if (designScans.includes(spec)) turnOn("design", file)
      else {
        turnOn("browser", file)
        selected.add(spec)
      }
    }
    const start = nodeOf(file, graph.packages)
    if (start === file && partsOfFile(file).length === 0 && !(file in graph.imports))
      return runEverything(`no part owns ${file}`, readers)
    const directJourney =
      file.startsWith(journeyFolder) && knownJourneys.has(journeyNameOf(file.slice(journeyFolder.length)))
    if (file.startsWith("apps/")) canNarrowJourneys = false
    const reached = new Set([start, gone].flatMap((from) => [...walk(from, (at) => importers.get(at) ?? [])]))
    for (const node of reached) {
      if (narrowed && inBrowser(node) && !browserSpec(node)) continue
      const pkg = byName.get(node)
      if (pkg) packages.add(pkg.name)
      if (pkg?.name === "web" || pkg?.name === "@airdesign/api") turnOn("pdf", file)
      const owned = pkg ? partsOfPackage(pkg) : partsOfFile(node)
      if (owned.includes("journeys")) {
        const name = node.startsWith(journeyFolder) && journeyNameOf(node.slice(journeyFolder.length))
        if (directJourney && knownJourneys.has(name)) selectedJourneys.add(name)
        else canNarrowJourneys = false
      }
      for (const part of owned) turnOn(part, file)
    }
  }
  return {
    everything: false,
    because: Object.fromEntries([...parts].filter(([part]) => !part.startsWith("unit:"))),
    parts: Object.fromEntries(ciParts.map((part) => [part, parts.has(part)])),
    unitTests: [...parts.keys()]
      .filter((part) => part.startsWith("unit:"))
      .map((part) => part.slice("unit:".length))
      .sort(),
    readers,
    packages: [...packages].sort(),
    browserSpecs: canNarrowBrowser ? [...selected].sort() : "all",
    browserSeconds: graph.browserSeconds,
    journeyNames: canNarrowJourneys ? [...selectedJourneys].sort() : "all",
    modelSpecs: allModels ? "all" : [...models].sort(),
  }
}

const readSpecCovers = (root, files) =>
  Object.fromEntries(
    files
      .filter((file) => /^specs\/[^/]+\/covers\.json$/.test(file))
      .map((file) => {
        const spec = file.split("/")[1]
        const { covers } = JSON.parse(fs.readFileSync(path.join(root, file), "utf8"))
        return [spec, { files: [...new Set(covers.map((cover) => cover.file))].sort(), replays: [] }]
      }),
  )

const withReplays = (covers, root) => {
  for (const { name, by } of replays(root)) if (covers[name]) covers[name].replays = by
  return covers
}

const workspaceDirs = (root, files) => {
  const patterns = []
  let inPackages = false
  for (const line of fs.readFileSync(path.join(root, "pnpm-workspace.yaml"), "utf8").split("\n")) {
    if (/^\S/.test(line)) inPackages = line.startsWith("packages:")
    const entry = inPackages && line.match(/^\s+-\s+["']?([^"'\s]+)/)
    if (entry) patterns.push(entry[1])
  }
  return files
    .filter((file) => file.endsWith("/package.json"))
    .map((file) => path.posix.dirname(file))
    .filter((dir) => patterns.some((pattern) => path.posix.matchesGlob(dir, pattern)))
}

const readPackages = (root, files) =>
  workspaceDirs(root, files).map((dir) => {
    const manifest = JSON.parse(fs.readFileSync(path.join(root, dir, "package.json"), "utf8"))
    const deps = { ...manifest.dependencies, ...manifest.devDependencies, ...manifest.peerDependencies }
    return {
      name: manifest.name,
      dir,
      deps: Object.keys(deps).filter((dep) => String(deps[dep]).startsWith("workspace:")),
    }
  })

const rootConfig = /^[^/]+\.(ts|mts|mjs)$/
const quotedPath = /["'`]((?:\.{1,2}\/)*[\w@.-]+(?:\/[\w@.-]+)*\/?)["'`]/g
const loadedModule = /(?:join|resolve|pathToFileURL|new URL)\([^()"'`]*?["'`]([^"'`]+\.(?:mjs|js|ts|tsx|mts))["'`]/g
const importSyntax = /(?:from|import)\s*\(?\s*["'`]([^"'`]+)["'`]/g
const relative = /^\.{1,2}\//
const listsJourneyNames = (file, quoted) => file === "tests/journeys/journey-shards.mjs" && quoted === journeyFolder

const specifiers = (file, source) => [
  ...[...source.matchAll(importSyntax)].map((match) => match[1]),
  ...[...source.matchAll(loadedModule)].map((match) => match[1]),
  ...[...source.matchAll(quotedPath)]
    .map((match) => match[1])
    .filter(
      (quoted) =>
        quoted.includes("/") &&
        quoted !== "./" &&
        !listsJourneyNames(file, quoted) &&
        (rootConfig.test(file) || inBrowser(file) || !/\.[a-z]+$/.test(quoted)),
    ),
]

const resolver = (files, packages) => {
  const children = new Map()
  for (const file of files) {
    const folder = path.posix.dirname(file)
    children.set(folder, [...(children.get(folder) ?? []), file])
  }
  const names = new Set(packages.map((pkg) => pkg.name))
  const web = packages.find((pkg) => pkg.dir === "apps/web")
  const asFile = (candidate) => {
    const stem = candidate.replace(/\.(js|mjs|ts|tsx|mts)$/, "")
    return [
      candidate,
      ...[".ts", ".tsx", ".mjs", ".js", ".mts", "/index.ts", "/index.mjs"].map((end) => stem + end),
    ].find((name) => files.has(name))
  }
  const asFolder = (from, specifier) => {
    const folder = path.posix
      .normalize(relative.test(specifier) ? path.posix.join(path.posix.dirname(from), specifier) : specifier)
      .replace(/\/$/, "")
    return children.has(folder) && (relative.test(specifier) || folder.split("/").length >= 3) ? folder : undefined
  }
  const node = (file) => ownerOf(file, packages)?.name ?? file
  return (from, all) => {
    const folders = all.map((specifier) => asFolder(from, specifier)).filter(Boolean)
    return all.flatMap((specifier) => {
      const bare = specifier.match(/^(@airdesign\/[\w-]+|web)(\/|$)/)
      if (bare && names.has(bare[1])) return [bare[1]]
      if (specifier.startsWith("@/")) return web ? [web.name] : []
      const local = relative.test(specifier)
        ? path.posix.normalize(path.posix.join(path.posix.dirname(from), specifier))
        : specifier
      const file = asFile(local) ?? folders.map((folder) => asFile(path.posix.join(folder, specifier))).find(Boolean)
      if (file) return [node(file)]
      const folder = asFolder(from, specifier)
      if (folder === undefined) {
        if (!relative.test(specifier)) return []
        const owner = ownerOf(local, packages)
        return [owner ? owner.name : goneNode(local)]
      }
      const owner = ownerOf(`${folder}/`, packages)
      return owner
        ? [owner.name]
        : children
            .get(folder)
            .filter((name) => code.test(name))
            .map(node)
    })
  }
}

const readImports = (root, files, packages) => {
  const resolve = resolver(new Set(files), packages)
  const names = new Set(packages.map((pkg) => pkg.name))
  const imports = {}
  for (const file of files.filter((name) => code.test(name))) {
    const from = nodeOf(file, packages)
    const targets = resolve(file, specifiers(file, fs.readFileSync(path.join(root, file), "utf8")))
      .filter(
        (target) =>
          target !== file && target !== from && (!testOrSpec.test(target) || (inBrowser(file) && browserSpec(target))),
      )
      .filter((target) => from === file || !names.has(target))
    if (targets.length > 0) imports[from] = [...new Set([...(imports[from] ?? []), ...targets])].sort()
  }
  return imports
}

export const readChangeGraph = (root) => {
  const files = worktreeFiles(root)
  const packages = readPackages(root, files)
  const browserSpecs = files.filter(browserSpec)
  return {
    browserSpecs,
    journeyNames: files
      .filter((file) => file.startsWith(journeyFolder))
      .map((file) => journeyNameOf(file.slice(journeyFolder.length)))
      .filter(Boolean),
    browserSeconds: readSpecSeconds(root).seconds,
    packages,
    imports: readImports(root, files, packages),
    reads: testReads(root, files),
    specCovers: withReplays(readSpecCovers(root, files), root),
  }
}

const jobPart = (job) =>
  /^journeys(?:$| [(/])/.test(job)
    ? "journeys"
    : /^(?:check \(([\w-]+)(?: \d+\/\d+)?\)|([\w-]+)(?: \(\d+\/\d+\))?)$/.exec(job)?.slice(1).find(Boolean)

let currentGraph

export const jobsReachedBy = (files) => {
  if (files === undefined) return () => true
  try {
    currentGraph ??= readChangeGraph(fileURLToPath(new URL("..", import.meta.url)))
    const { parts } = changeMap(files, currentGraph)
    return (job) => parts[jobPart(job)] !== false
  } catch {
    return () => true
  }
}

const wholeSourceJob = (job) =>
  Object.fromEntries(Object.entries(job).filter(([key]) => key !== "shard" && key !== "unitTests"))

const unitShardBudget = 900

const unitShardCount = (keys, seconds) => {
  for (let total = 1; total < keys.length; total += 1) {
    const { loads, shares } = weightedShares({ keys, seconds, total })
    if (loads.every((load, index) => load <= unitShardBudget || shares[index].length === 1)) return total
  }
  return Math.max(1, keys.length)
}

const narrowedSourceJobs = (active, unitTests, root) => {
  const firstSource = active.findIndex((job) => job.part === "source")
  if (firstSource === -1) return active
  const source = wholeSourceJob(active[firstSource])
  const total = unitShardCount(unitTestsIn(unitTests, unitTestFiles(root)), readUnitSeconds(root))
  const narrowed =
    total === 1
      ? [source]
      : [
          { ...source, unitTests: "[]" },
          ...Array.from({ length: total }, (_, index) => ({ part: "source", shard: `${index + 1}/${total}` })),
        ]
  return active.flatMap((job, index) => (job.part === "source" ? (index === firstSource ? narrowed : []) : [job]))
}

export const checkJobsFor = (result, jobs, root = path.resolve(import.meta.dirname, "..")) => {
  const active = narrowedSourceJobs(
    jobs.filter((job) => result.parts[job.part] === true),
    result.unitTests,
    root,
  )
  if (result.browserSpecs === "all" || result.browserSpecs.length === 0) return active
  const firstBrowser = active.findIndex((job) => job.part === "browser")
  if (firstBrowser === -1) return active
  const limit = active.filter((job) => job.part === "browser").length
  const narrowed = browserJobs(result.browserSpecs, result.browserSeconds, limit)
  return active.flatMap((job, index) => (job.part === "browser" ? (index === firstBrowser ? narrowed : []) : [job]))
}

export const githubOutput = (result, jobs, root) => [
  ...ciParts.map((part) => `${part}=${String(result.parts[part])}`),
  `journey-names=${result.journeyNames === "all" || result.journeyNames.length === 0 ? "" : JSON.stringify(result.journeyNames)}`,
  `unit-tests=${result.unitTests === "all" ? "all" : JSON.stringify(result.unitTests)}`,
  `model-specs=${result.modelSpecs === "all" ? "all" : JSON.stringify(result.modelSpecs)}`,
  `check=${JSON.stringify(checkJobsFor(result, jobs, root))}`,
]

export const decisionLines = (result) =>
  result.everything
    ? [`every part runs: ${result.because}`]
    : [
        ...ciParts.map((part) =>
          result.parts[part] ? `${part} runs, for ${result.because[part]}` : `${part} skips: nothing it judges changed`,
        ),
        ...(result.browserSpecs.length > 0 && result.browserSpecs !== "all"
          ? [`browser specs: ${result.browserSpecs.join(" ")}`]
          : []),
        ...(result.journeyNames !== "all" && result.journeyNames.length > 0
          ? [`journeys: ${result.journeyNames.join(" ")}`]
          : []),
        ...(result.parts["model-check"] && result.modelSpecs !== "all"
          ? [`model specs: ${result.modelSpecs.join(" ")}`]
          : []),
        `unit tests: ${result.unitTests.length === 0 ? "none" : result.unitTests.join(" ")}`,
      ]

const flagValue = (argv, flag) => {
  const at = argv.indexOf(flag)
  return at === -1 ? undefined : argv[at + 1]
}

export const decide = (argv, root) => {
  const jobs = JSON.parse(flagValue(argv, "--jobs") ?? "[]")
  const listed = flagValue(argv, "--paths")
  let result
  try {
    const changed = listed === undefined ? null : fs.readFileSync(listed, "utf8").split("\n").filter(Boolean)
    result = changeMap(changed, argv.includes("--full") ? { packages: [], imports: {} } : readChangeGraph(root), {
      full: argv.includes("--full"),
    })
  } catch (error) {
    result = runEverything(`the map failed: ${error.message}`)
  }
  return { lines: githubOutput(result, jobs, root), said: decisionLines(result) }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { lines, said } = decide(process.argv.slice(2), process.cwd())
  for (const line of said) console.error(line)
  for (const line of lines) console.log(line)
}
