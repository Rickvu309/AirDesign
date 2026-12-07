import fs from "node:fs"
import path from "node:path"

export const featureFolder = ".agents/skills/verify-airdesign/features"
export const journeyFolder = ".agents/skills/verify-airdesign/journeys"
export const indexFile = `${featureFolder}/README.md`
export const listHeading = "## Features"

const journeyNamesIn = (root) =>
  fs
    .readdirSync(path.join(root, journeyFolder))
    .filter((file) => file.endsWith(".mjs") && !file.endsWith(".test.mjs"))
    .map((file) => file.slice(0, -".mjs".length))

export const featureLine = ({ file, text }, journeys) => {
  const title = /^# (.+)$/m.exec(text)?.[1]
  if (title === undefined) throw new Error(`${featureFolder}/${file} has no "# title" line`)
  const named = journeys.filter((journey) => text.includes(`\`${journey}\``))
  return {
    title,
    line: `- [${title}](./${file})${named.length === 0 ? "" : `: ${named.map((name) => `\`${name}\``).join(", ")}`}`,
  }
}

export const featureList = (pages, journeys) =>
  pages
    .map((page) => featureLine(page, journeys))
    .toSorted((a, b) =>
      a.title.toLowerCase() < b.title.toLowerCase() ? -1 : a.title.toLowerCase() > b.title.toLowerCase() ? 1 : 0,
    )
    .map(({ line }) => line)

export const withFeatureList = (index, lines) => {
  const found = index.indexOf(`\n${listHeading}\n`)
  if (found === -1) throw new Error(`${indexFile} has no "${listHeading}" heading`)
  return `${index.slice(0, found + 1)}${listHeading}\n\n${lines.join("\n")}\n`
}

export const wantedIndex = (root) => {
  const folder = path.join(root, featureFolder)
  const pages = fs
    .readdirSync(folder)
    .filter((file) => file.endsWith(".md") && file !== "README.md")
    .map((file) => ({ file, text: fs.readFileSync(path.join(folder, file), "utf8") }))
  const index = fs.readFileSync(path.join(root, indexFile), "utf8")
  return withFeatureList(index, featureList(pages, journeyNamesIn(root)))
}

export const featureIndexIsStale = (root) => wantedIndex(root) !== fs.readFileSync(path.join(root, indexFile), "utf8")

export const writeFeatureIndex = (root) => {
  const wanted = wantedIndex(root)
  const file = path.join(root, indexFile)
  if (wanted === fs.readFileSync(file, "utf8")) return false
  fs.writeFileSync(file, wanted)
  return true
}
