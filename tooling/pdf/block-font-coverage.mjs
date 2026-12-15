import { readFile, readdir, writeFile } from "node:fs/promises"
import { spawnSync } from "node:child_process"
import { fileURLToPath } from "node:url"
import * as hb from "harfbuzzjs"
import { packageBuild } from "../shared/package-build.mjs"

const repo = fileURLToPath(new URL("../../", import.meta.url))

const build = spawnSync("pnpm", ["--filter", "@airdesign/fonts", "--filter", "@airdesign/doom", "build"], {
  cwd: repo,
  stdio: "inherit",
})
if (build.status !== 0) throw new Error("Could not build fonts and doom", { cause: build.error })

await import("../../apps/api/src/source-hooks.ts")
const { FontSource } = await import("../../apps/api/src/platform/font-source.ts")
const { storedFace, familyOf } = await packageBuild(repo, "@airdesign/doom")
const { fontRevision, pickServedFace, regularWeight, boldWeight } = await packageBuild(repo, "@airdesign/fonts")

const cache = new Map()
const source = new FontSource({
  read: async (key) => cache.get(key),
  write: async (key, bytes) => cache.set(key, bytes),
})
const styles = new URL("../../packages/taste/files/procedures/choose-style/styles/", import.meta.url)
const styleFiles = (await readdir(styles)).filter((file) => file.endsWith(".json"))
const families = new Set()
for (const file of styleFiles) {
  const { fonts, variables, variants } = JSON.parse(await readFile(new URL(file, styles), "utf8"))
  for (const font of Object.values(fonts)) families.add(familyOf(font))
  for (const layer of [variables, ...Object.values(variants).map(({ variables }) => variables)]) {
    const mono = layer?.["font.mono"]
    if (typeof mono === "string") families.add(familyOf(mono))
  }
}
const core = new URL("../../packages/taste/files/variables/core.json", import.meta.url)
for (const [name, value] of Object.entries(JSON.parse(await readFile(core, "utf8"))))
  if (name.startsWith("font.") && typeof value === "string") families.add(familyOf(value))
families.add("Noto Sans Symbols 2")
const lettering = new URL("../../packages/taste/files/fonts/lettering-widths.json", import.meta.url)
families.add(JSON.parse(await readFile(lettering, "utf8")).face)
const codePoints = []
const indexByFile = new Map()
const indexByRanges = new Map()

async function coverageOf(family, file) {
  const key = JSON.stringify([family, file])
  const held = indexByFile.get(key)
  if (held !== undefined) return held
  const bytes = await source.file(family, file)
  if (bytes === undefined) throw new Error(`Missing served file ${family} / ${file}`)
  const blob = new hb.Blob(bytes)
  const face = new hb.Face(blob, 0)
  const font = new hb.Font(face)
  const ranges = []
  try {
    for (const point of face.collectUnicodes()) {
      if (!font.nominalGlyph(point)) continue
      const last = ranges.at(-1)
      if (last !== undefined && last[1] + 1 === point) last[1] = point
      else ranges.push([point, point])
    }
  } finally {
    font.dispose()
    face.dispose()
    blob.dispose()
  }
  if (ranges.length === 0) throw new Error(`Missing cmap for ${family} / ${file}`)
  const encoded = JSON.stringify(ranges)
  let index = indexByRanges.get(encoded)
  if (index === undefined) {
    index = codePoints.length
    codePoints.push(ranges)
    indexByRanges.set(encoded, index)
  }
  indexByFile.set(key, index)
  return index
}

const faces = {}
for (const family of [...families].sort()) {
  const weights = {}
  for (let weight = 100; weight <= 900; weight += 100) {
    const { font, bold } = storedFace(family, weight)
    const manifest = await source.family(font)
    if (!manifest.ok) throw new Error(`Missing served family ${font}`)
    const slants = {}
    for (const [slant, italic] of [
      ["normal", false],
      ["italic", true],
    ]) {
      const face = pickServedFace(manifest.faces, bold ? boldWeight : regularWeight, italic)
      if (face === undefined) throw new Error(`Missing served face ${font} / ${slant}`)
      slants[slant] = await coverageOf(family, face.file)
    }
    weights[weight] = slants
  }
  faces[family] = weights
}

const encodedRanges = codePoints.map((ranges) => {
  const lines = []
  const toHex = (point) => point.toString(16)
  for (let at = 0; at < ranges.length; at += 10) {
    lines.push(
      ranges
        .slice(at, at + 10)
        .map(([first, last]) => (first === last ? toHex(first) : `${toHex(first)}-${toHex(last)}`))
        .join(" "),
    )
  }
  return lines
})

const destination = new URL("../../packages/taste/src/testing/block-font-coverage.ts", import.meta.url)
await writeFile(destination, `export default ${JSON.stringify({ fontRevision, faces, codePoints: encodedRanges })}\n`)
const format = spawnSync("pnpm", ["exec", "oxfmt", destination.pathname], {
  cwd: repo,
  stdio: "inherit",
})
if (format.status !== 0) throw new Error("Could not format font coverage", { cause: format.error })
