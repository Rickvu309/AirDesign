import { readFileSync } from "node:fs"
import path from "node:path"

const specifierPattern = /["'`]((?:\.{1,2}\/|@\/|@airdesign\/)[^"'`\s]*)["'`]/g
const readable = /\.(?:[cm]?[jt]sx?|json)$/
const extensions = [
  "",
  ".ts",
  ".tsx",
  ".mts",
  ".cts",
  ".js",
  ".jsx",
  ".mjs",
  ".cjs",
  ".json",
  "/index.ts",
  "/index.tsx",
  "/index.js",
  "/index.mjs",
]
const rerunAll = (file) => /(?:^|\/)package\.json$/.test(file) || /(?:^|\/)(?:vitest|vite)\.config\.[^/]+$/.test(file)
const vitestConfig = "vitest.config.mts"

const resolverFor = (files) => {
  const known = new Set(files)
  const byFolder = Map.groupBy(files, (file) => path.posix.dirname(file))
  const targetsOf = (file, written) => {
    const specifier = written.split("?")[0]
    if (specifier.startsWith("@airdesign/")) {
      const [, name, ...rest] = specifier.split("/")
      const folders = [`packages/${name}/src`, `apps/${name}/src`]
      const prefixes = folders.map((folder) => (rest.length === 0 ? `${folder}/index.` : `${folder}/${rest.join("/")}`))
      return files.filter((each) => prefixes.some((prefix) => each.startsWith(prefix)))
    }
    const base = specifier.startsWith("@/")
      ? path.posix.join("apps/web/src", specifier.slice(2))
      : path.posix.join(path.posix.dirname(file), specifier)
    if (/[*{]/.test(base)) return files.filter((each) => path.posix.matchesGlob(each, base))
    const stem = base.replace(/\/$/, "")
    const found = [stem, stem.replace(/\.[cm]?jsx?$/, "")]
      .flatMap((each) => extensions.map((extension) => each + extension))
      .filter((each) => known.has(each))
    return found.length > 0 ? found : (byFolder.get(stem) ?? [])
  }
  const resolved = new Map()
  return (file, specifier) => {
    const key = specifier.startsWith(".") ? `${path.posix.dirname(file)}\0${specifier}` : specifier
    if (!resolved.has(key)) resolved.set(key, targetsOf(file, specifier))
    return resolved.get(key)
  }
}

export const vitestScopes = (root, files) =>
  configScopes(readFileSync(path.join(root, vitestConfig), "utf8"), new Set(files))

export const importsOf = (root, files, read = (file) => readFileSync(path.join(root, file), "utf8")) => {
  const resolve = resolverFor(files)
  const graph = new Map()
  for (const file of files) {
    if (!readable.test(file) || file.endsWith(".json")) continue
    let text
    try {
      text = read(file)
    } catch {
      continue
    }
    const targets = new Set()
    for (const [, specifier] of text.matchAll(specifierPattern))
      for (const target of resolve(file, specifier)) targets.add(target)
    graph.set(file, targets)
  }
  return graph
}

const closureFrom = (graph, starts) => {
  const seen = new Set(starts)
  const queue = [...seen]
  while (queue.length > 0)
    for (const target of graph.get(queue.pop()) ?? [])
      if (!seen.has(target)) {
        seen.add(target)
        queue.push(target)
      }
  return seen
}

const importersFrom = (graph, starts) => {
  const importers = new Map()
  for (const [file, targets] of graph)
    for (const target of targets) {
      if (!importers.has(target)) importers.set(target, [])
      importers.get(target).push(file)
    }
  return closureFrom(importers, starts)
}

const snapshotTest = (file) => {
  const match = /^(.*)\/__snapshots__\/([^/]+)\.snap$/.exec(file)
  return match ? `${match[1]}/${match[2]}` : undefined
}

export const configScopes = (text, known) => {
  const at = text.indexOf("projects:")
  const chunks = at === -1 ? [[undefined, text]] : [[undefined, text.slice(0, at)]]
  if (at !== -1) {
    const rest = text.slice(at)
    const names = [...rest.matchAll(/name:\s*["'`]([^"'`]+)["'`]/g)]
    chunks.push([undefined, rest.slice(0, names[0]?.index ?? rest.length)])
    names.forEach((name, index) =>
      chunks.push([name[1], rest.slice(name.index, names[index + 1]?.index ?? rest.length)]),
    )
  }
  return chunks.flatMap(([project, chunk]) =>
    [...chunk.matchAll(/["'`]([^"'`\s]+)["'`]/g)]
      .filter((named) => known.has(named[1]) && !/dirname,\s*$/.test(chunk.slice(0, named.index)))
      .map((named) => ({ project, file: named[1] })),
  )
}

export const relatedTestsOf = ({ changed, tests, graph, scopes = [], projects = {} }) => {
  if (changed.some(rerunAll)) return [...tests]
  const configured = closureFrom(graph, [vitestConfig])
  if (changed.some((file) => configured.has(file))) return [...tests]
  const whole = new Set()
  for (const { project, file } of scopes) {
    const reached = closureFrom(graph, [file])
    if (!changed.some((each) => reached.has(each))) continue
    if (project === undefined || projects[project] === undefined) return [...tests]
    for (const test of projects[project]) whole.add(test)
  }
  const touched = importersFrom(graph, changed)
  const snapshots = new Set(changed.flatMap((file) => snapshotTest(file) ?? []))
  return tests.filter((test) => whole.has(test) || touched.has(test) || snapshots.has(test))
}
