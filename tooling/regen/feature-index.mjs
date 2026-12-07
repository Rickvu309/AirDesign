import { execFileSync } from "node:child_process"
import fs from "node:fs"
import path from "node:path"
import { RegenError } from "./engine.mjs"

export const featureFolder = ".agents/skills/verify-airdesign/features"
export const journeyFolder = ".agents/skills/verify-airdesign/journeys"
export const indexFile = `${featureFolder}/README.md`
export const listHeading = "## Features"

const journeyNamesIn = (root) =>
  fs
    .readdirSync(path.join(root, journeyFolder))
    .filter((file) => file.endsWith(".mjs") && !file.endsWith(".test.mjs"))
    .map((file) => file.slice(0, -".mjs".length))

const afterLine = /^After: ([a-z0-9-]+)$/m

const titleOf = ({ file, text }) => {
  const title = /^# (.+)$/m.exec(text)?.[1]
  if (title === undefined) throw new RegenError(`${featureFolder}/${file} has no "# title" line`)
  return title
}

const stemOf = ({ file }) => file.slice(0, -".md".length)

export const orderPages = (pages) => {
  const byTitle = (a, b) => titleOf(a).toLowerCase().localeCompare(titleOf(b).toLowerCase())
  const after = new Map(pages.map((page) => [stemOf(page), afterLine.exec(page.text)?.[1]]))
  const roots = pages.filter((page) => after.get(stemOf(page)) === undefined)
  if (pages.length > 0 && roots.length !== 1)
    throw new RegenError(
      `${roots.map(({ file }) => file).join(", ")} declare no "After: <page>" line; only the first page may skip it`,
    )
  for (const page of pages) {
    const parent = after.get(stemOf(page))
    if (parent !== undefined && !after.has(parent))
      throw new RegenError(`${page.file} comes after ${parent}, which is not a feature page`)
  }
  const ordered = []
  const place = (page) => {
    ordered.push(page)
    for (const child of pages.filter((each) => after.get(stemOf(each)) === stemOf(page)).toSorted(byTitle)) place(child)
  }
  for (const root of roots) place(root)
  if (ordered.length !== pages.length) {
    const lost = pages.filter((page) => !ordered.includes(page)).map(({ file }) => file)
    throw new RegenError(`${lost.join(", ")} follow each other in a circle`)
  }
  return ordered
}

export const featureLine = (page, journeys) => {
  const named = journeys.filter((journey) => page.text.includes(`\`${journey}\``))
  return `- [${titleOf(page)}](./${page.file})${named.length === 0 ? "" : `: ${named.map((name) => `\`${name}\``).join(", ")}`}`
}

export const featureList = (pages, journeys) => orderPages(pages).map((page) => featureLine(page, journeys))

export const withFeatureList = (index, lines) => {
  const found = index.indexOf(`\n${listHeading}\n`)
  if (found === -1) throw new RegenError(`${indexFile} has no "${listHeading}" heading`)
  return `${index.slice(0, found + 1)}${listHeading}\n\n${lines.join("\n")}\n`
}

export const indexIsMissing = (root) => !fs.existsSync(path.join(root, indexFile))

const committedIndex = (root) => {
  try {
    return execFileSync("git", ["show", `HEAD:${indexFile}`], {
      cwd: root,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    })
  } catch {
    throw new RegenError(
      `${indexFile} is missing and no commit holds a copy. Restore it from git history, then run again`,
    )
  }
}

export const wantedIndex = (root) => {
  const folder = path.join(root, featureFolder)
  const pages = fs
    .readdirSync(folder)
    .filter((file) => file.endsWith(".md") && file !== "README.md")
    .map((file) => ({ file, text: fs.readFileSync(path.join(folder, file), "utf8") }))
  const index = indexIsMissing(root) ? committedIndex(root) : fs.readFileSync(path.join(root, indexFile), "utf8")
  return withFeatureList(index, featureList(pages, journeyNamesIn(root)))
}

export const featureIndexIsStale = (root) =>
  indexIsMissing(root) || wantedIndex(root) !== fs.readFileSync(path.join(root, indexFile), "utf8")

export const writeFeatureIndex = (root) => {
  const wanted = wantedIndex(root)
  const file = path.join(root, indexFile)
  if (!indexIsMissing(root) && wanted === fs.readFileSync(file, "utf8")) return false
  fs.writeFileSync(file, wanted)
  return true
}
