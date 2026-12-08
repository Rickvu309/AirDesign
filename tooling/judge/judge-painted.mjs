import { existsSync } from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { packageBuild, packageFolder } from "../../scripts/package-build.mjs"

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..")
const [checkout, selection, ...names] = process.argv.slice(2)
const { variant = undefined, includeDrawings = [] } = JSON.parse(selection) ?? {}
const shown = ({ id: _id, children, ...layer }) => ({ ...layer, children: children.map(shown) })
const [{ blockPainter, looksOf }, doom, taste, served, { FontSource }, { loadMeasure }] = await Promise.all([
  packageBuild(repo, "@airdesign/api", "platform/testing/painted-block.js"),
  packageBuild(checkout, "@airdesign/doom"),
  packageBuild(checkout, "@airdesign/taste"),
  packageBuild(checkout, "@airdesign/fonts"),
  packageBuild(checkout, "@airdesign/api", "platform/font-source.js"),
  packageBuild(repo, "@airdesign/api", "platform/bake-measure.js"),
])
const sampleSource = path.join(packageFolder(checkout, "@airdesign/taste"), "src", "testing", "samples.ts")
const hasSamples = existsSync(sampleSource)
if (!hasSamples && variant !== undefined) throw new Error("the judged code has no variant samples")
const { companionOf, sampleOf } = hasSamples
  ? await packageBuild(checkout, "@airdesign/taste", "testing/samples.js")
  : { sampleOf: () => ({}) }
const paint = blockPainter({
  doom,
  block: taste.block,
  FontSource,
  loadMeasure: (source, fold, layout, stopped, options) =>
    loadMeasure(source, fold, layout, stopped, { ...options, code: { doom, served } }),
})
const looks = looksOf(taste.styles)
const minimums = new Map(taste.blocks().map(({ name, minimum }) => [name, minimum.w]))
const results = {}
for (const name of names) {
  try {
    if (companionOf?.(name) !== undefined) throw new Error("the judged sample has a companion block")
    const sample = sampleOf(name, variant)
    const painted = {}
    const paintedDrawing = {}
    for (const format of taste.formats) {
      const byLook = {}
      for (const look of looks) {
        const checks = []
        for (const width of [undefined, minimums.get(name)]) {
          const input = width === undefined ? sample : {}
          const {
            fold,
            slide,
            painted: resolved,
            texts,
          } = await paint({ name, theme: look.theme, size: format.size, width, input })
          if (width === undefined && includeDrawings.includes(name))
            paintedDrawing[`${format.name}/${look.style}`] = {
              background: doom.slideBackground(fold, slide),
              layers: resolved.map(shown),
            }
          checks.push(texts.map(({ lines }) => lines.map(({ start, end }) => [start, end])))
        }
        byLook[look.style] = checks
      }
      painted[format.name] = byLook
    }
    results[name] = { painted, ...(includeDrawings.includes(name) ? { paintedDrawing } : {}) }
  } catch (error) {
    results[name] = { paintError: `painted lines unavailable for ${name}: ${error.message}` }
  }
}
process.stdout.write(JSON.stringify(results))
