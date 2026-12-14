import fs from "node:fs"
import { createRequire } from "node:module"
import os from "node:os"
import path from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..")
const catalog = JSON.parse(fs.readFileSync(path.join(root, "packages/fonts/src/catalog.json"), "utf8"))
const out = path.join(root, "packages/taste/src/families/sound/glyphs")
const cache = path.join(process.env.XDG_CACHE_HOME ?? path.join(os.homedir(), ".cache"), "airdesign-sound-glyphs")
const fontsRequire = createRequire(path.join(root, "packages/fonts/package.json"))

const span = (from, to) => Array.from({ length: to - from + 1 }, (_, at) => String.fromCodePoint(from + at))
const vietnamese = "ÀÁẢÃẠĂẰẮẲẴẶÂẦẤẨẪẬĐÈÉẺẼẸÊỀẾỂỄỆÌÍỈĨỊÒÓỎÕỌÔỒỐỔỖỘƠỜỚỞỠỢÙÚỦŨỤƯỪỨỬỮỰỲÝỶỸỴ"
const latin = [...span(0x41, 0x5a), ...vietnamese, ...span(0x30, 0x39), ..."!?.,~-'\"…♥♪"]
const kana = [...span(0x3041, 0x3096), ...span(0x30a1, 0x30fa), ..."ー・゛゜！？〜"]

export const faces = [
  { name: "bangers", file: "ofl/bangers/Bangers-Regular.ttf", letters: latin },
  { name: "anton", file: "ofl/anton/Anton-Regular.ttf", letters: latin },
  { name: "sedgwick", file: "ofl/sedgwickavedisplay/SedgwickAveDisplay-Regular.ttf", letters: latin },
  { name: "dela", file: "ofl/delagothicone/DelaGothicOne-Regular.ttf", letters: [...latin, ...kana] },
]

async function fontBytes(file) {
  const local = path.join(cache, catalog.revision, file)
  if (!fs.existsSync(local)) {
    const response = await fetch(`https://raw.githubusercontent.com/google/fonts/${catalog.revision}/${file}`)
    if (!response.ok) throw new Error(`${file}: ${String(response.status)}`)
    fs.mkdirSync(path.dirname(local), { recursive: true })
    fs.writeFileSync(local, Buffer.from(await response.arrayBuffer()))
  }
  return fs.readFileSync(local)
}

const enclosing = (contour) => {
  const points = contour.flatMap(({ points }) => points.flatMap((v, at) => (at % 2 === 0 ? [[v, points[at + 1]]] : [])))
  const area = points.reduce((sum, [x, y], at) => {
    const [nx, ny] = points[(at + 1) % points.length]
    return sum + x * ny - nx * y
  }, 0)
  return Math.abs(area) > 1
}

export function bakeFace(hb, bytes, letters) {
  const face = new hb.Face(new hb.Blob(bytes), 0)
  const font = new hb.Font(face)
  const glyphOf = (text) => {
    const buffer = new hb.Buffer()
    buffer.addText(text)
    buffer.guessSegmentProperties()
    hb.shape(font, buffer)
    const shaped = buffer.getGlyphInfos().map((info, at) => ({ ...info, ...buffer.getGlyphPositions()[at] }))
    return shaped
  }
  const [capital] = glyphOf("H")
  const cap = -font.glyphExtents(capital.codepoint).height
  const k = 1000 / cap
  const numbers = (values) => values.map((v, at) => (at > 0 && v >= 0 ? " " : "") + String(v)).join("")
  const baked = { letters: "", advances: [], paths: [] }
  for (const letter of letters) {
    const shaped = glyphOf(letter)
    if (shaped.some(({ codepoint }) => codepoint === 0)) continue
    let x = 0
    const contours = []
    for (const glyph of shaped) {
      for (const { type, values } of font.glyphToJson(glyph.codepoint)) {
        if (type === "Z") continue
        const points = values.map((v, at) =>
          Math.round((at % 2 === 0 ? v + x + glyph.xOffset : -(v + glyph.yOffset)) * k),
        )
        if (type === "M") contours.push([])
        contours.at(-1).push({ type, points })
      }
      x += glyph.xAdvance
    }
    let d = ""
    let pen = [0, 0]
    for (const contour of contours.filter(enclosing)) {
      for (const { type, points } of contour) {
        const moved = type === "M" && d === "" ? points : points.map((v, at) => v - pen[at % 2])
        d += (d === "" ? "M" : type.toLowerCase()) + numbers(moved)
        pen = points.slice(-2)
      }
      d += "z"
      pen = contour[0].points
    }
    baked.letters += letter
    baked.advances.push(Math.round(x * k))
    baked.paths.push(d)
  }
  const space = glyphOf(" ")[0]
  return { cap: 1000, space: Math.round(space.xAdvance * k), ...baked }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const hb = await import(pathToFileURL(fontsRequire.resolve("harfbuzzjs")).href)
  fs.mkdirSync(out, { recursive: true })
  for (const { name, file, letters } of faces) {
    const baked = bakeFace(hb, await fontBytes(file), letters)
    fs.writeFileSync(path.join(out, `${name}.json`), JSON.stringify(baked) + "\n")
    console.log(`${name}: ${String(baked.paths.length)} glyphs`)
  }
}
