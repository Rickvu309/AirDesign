import fs from "node:fs"
import path from "node:path"

const piece = String.raw`[\w@.-]+(?:\/[\w@.-]+)*\/?`
const quote = "[\"'`]"
const single = new RegExp(`${quote}((?:\\.{1,2}\\/)*${piece})${quote}`, "g")
const joined = new RegExp(`(?:${quote}${piece}${quote}\\s*,\\s*)+${quote}${piece}${quote}`, "g")
const templateFolder = /`((?:\.{1,2}\/)+[\w@.-]+(?:\/[\w@.-]+)*\/)\$\{/g
const testFile = /\.test\.(mjs|mts|ts|tsx)$/
const qualityCardReads = ["packages/doom/src/", "packages/taste/src/", "packages/taste/files/"]
const readsTheScanMisses = {
  "packages/pdf/src/": ["apps/api/fonts/", "tests/fixtures/fonts/"],
  "packages/taste/src/quality-cards/": qualityCardReads,
  "packages/taste/src/quality-cards-calendar-heat-map/": qualityCardReads,
}
const catalogChecks = new Set([
  "packages/taste/src/catalog/find-asks.test.ts",
  "packages/agent/src/guide-drift.test.ts",
  "packages/taste/src/guide-links.test.ts",
  "packages/taste/src/guide-examples.test.ts",
])
const catalogRead = (file) =>
  (file.startsWith("packages/taste/files/") && file.endsWith("/SKILL.md")) ||
  /^packages\/taste\/src\/blocks\/.+\/block\.ts$/.test(file)
const missedReadsOf = (test) =>
  Object.entries(readsTheScanMisses).flatMap(([reader, reads]) => (test.startsWith(reader) ? reads : []))
const importedScript = /^(?:scripts|tooling\/[^/]+)\/[^/]+\.mjs$/
const testOrSpec = /\.(test|spec)\.[a-z]+$/
const withExtension = /\.[a-z]+$/i
const packageOf = (file) => /^(?:apps|packages)\/[^/]+\//.exec(file)?.[0]

const folders = (files) => {
  const found = new Set()
  for (const file of files)
    for (let folder = path.posix.dirname(file); folder !== "."; folder = path.posix.dirname(folder)) found.add(folder)
  return found
}

const relative = /^\.{1,2}\//

const placesOf = (name, from) => {
  const normal = path.posix.normalize(name)
  return relative.test(name)
    ? [normal, path.posix.normalize(path.posix.join(path.posix.dirname(from), name))]
    : [normal]
}

const readableFolder = (folder, { name, from }) => {
  const owner = packageOf(`${folder}/`)
  return owner === undefined || from.startsWith(owner) || (relative.test(name) && `${folder}/` !== owner)
}

const linksFor = (found, tracked, inFolder) => {
  const { name, from, direct } = found
  const places = placesOf(name, from)
  return places.flatMap((place) => {
    if ((testOrSpec.test(place) && !direct) || (relative.test(name) && importedScript.test(place))) return []
    if (tracked.has(place)) return [place]
    const folder = place.replace(/\/$/, "")
    if (inFolder.has(folder) && folder.includes("/") && readableFolder(folder, found)) return [`${folder}/`]
    const resolved = place === places.at(-1) && !relative.test(place)
    return withExtension.test(place) && resolved && (direct || !relative.test(name)) ? [place] : []
  })
}

const readsAFile =
  /\b(?:readFileSync|readFile|readdirSync|readdir|statSync|lstatSync|existsSync|globSync|createReadStream|read|readText|readJson|readRule|import|join|resolve|URL|pathToFileURL|fileURLToPath)\s*\(/
const readsFromDisk =
  /\b(?:readFileSync|readFile|readdirSync|readdir|statSync|lstatSync|existsSync|globSync|createReadStream)\s*\(/
const linesBefore = 3
const helperLines = 3
const helperStart = /(?:\bconst\s+(\w+)\s*=\s*(?:async\s*)?\(|\bfunction\s+(\w+)\s*\()/

const readingHelpers = (lines) =>
  lines.flatMap((line, number) => {
    const found = helperStart.exec(line)
    const name = found?.[1] ?? found?.[2]
    return name !== undefined && readsFromDisk.test(lines.slice(number, number + helperLines + 1).join("\n"))
      ? [name]
      : []
  })

const scriptTest = /^(?:scripts|tooling\/[^/]+)\/[^/]+\.test\.mjs$/

const namesIn = (text, test) => {
  const lines = text.split("\n")
  const offsets = [0]
  for (const line of lines) offsets.push(offsets.at(-1) + line.length + 1)
  const lineOf = (at) => {
    let low = 0
    let high = offsets.length - 1
    while (low < high) {
      const middle = (low + high + 1) >> 1
      if (offsets[middle] <= at) low = middle
      else high = middle - 1
    }
    return low
  }
  const helpers = scriptTest.test(test) ? [] : readingHelpers(lines)
  const helperCall = helpers.length === 0 ? undefined : new RegExp(`\\b(?:${helpers.join("|")})\\s*\\(`)
  const reads = (chunk) => readsAFile.test(chunk) || (helperCall?.test(chunk) ?? false)
  const readingLines = lines.flatMap((line, number) => (reads(line) ? [number] : []))
  const usedInARead = (at) => {
    const name = /(?:const|let|var)\s+(\w+)\s*=\s*$/.exec(text.slice(Math.max(0, at - 80), at))?.[1]
    if (name === undefined) return false
    const own = lineOf(at)
    const mention = new RegExp(`\\b${name}\\b`)
    return readingLines.some((number) => number !== own && mention.test(lines[number]))
  }
  const nearARead = (at) =>
    reads(lines.slice(Math.max(0, lineOf(at) - linesBefore), lineOf(at) + 1).join("\n")) || usedInARead(at)
  const direct = (at) => readsFromDisk.test(lines[lineOf(at)])
  const names = [...text.matchAll(single), ...text.matchAll(templateFolder)]
    .filter((match) => nearARead(match.index))
    .map((match) => ({ name: match[1], direct: direct(match.index) }))
  for (const run of text.matchAll(joined)) {
    if (!nearARead(run.index)) continue
    const parts = [...run[0].matchAll(single)].map((match) => match[1])
    for (let start = 0; start < parts.length - 1; start++)
      names.push({ name: parts.slice(start).join("/"), direct: direct(run.index) })
  }
  return names
}

export const testReads = (root, files) => {
  const tracked = new Set(files)
  const inFolder = folders(files)
  const catalog = files.filter(catalogRead)
  return Object.fromEntries(
    files
      .filter((file) => testFile.test(file) && fs.existsSync(path.join(root, file)))
      .map((test) => {
        const names = namesIn(fs.readFileSync(path.join(root, test), "utf8"), test)
        const links = names
          .flatMap((found) => linksFor({ ...found, from: test }, tracked, inFolder))
          .filter((link) => link !== test)
        const throughProduct = catalogChecks.has(test) ? catalog : []
        return [test, [...new Set([...links, ...missedReadsOf(test), ...throughProduct])].sort()]
      }),
  )
}

export const readersOf = (reads, file) =>
  Object.entries(reads)
    .filter(([, links]) => links.some((link) => link === file || (link.endsWith("/") && file.startsWith(link))))
    .map(([test]) => test)
    .sort()

export const pinnedBy = (reads, changed) =>
  Object.entries(reads)
    .filter(([, links]) => links.some((link) => changed.includes(link)))
    .map(([test]) => test)
    .sort()
