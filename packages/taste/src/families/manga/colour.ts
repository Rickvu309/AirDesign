import { combinePaths, pathIslands } from "@airdesign/doom"
import { counts } from "../../tree/index.js"
import { clothArt, colourArt as art } from "./colour-art.js"
import type { CharacterSpec } from "./character.js"
import { mangaFacts as f } from "./facts.js"
import { type Stroke, mapped } from "./ink.js"
import { fine, pointsOf, shadowOf, union, within } from "./outline.js"
import { type Script, scriptOf } from "./scripts.js"

const c = counts({
  skinScene: 0.12,
  skinShade: 0.14,
  shirtScene: 0.06,
  shirtShade: 0.48,
  clothScene: 0.35,
  clothShade: 0.42,
  highlight: 0.45,
  deep: 0.35,
  min: 28,
  plane: 0.28,
  fold: 0.1,
  jaw: 0.06,
  cheek: 0.05,
  shine: 0.28,
  brow: 0.22,
  rim: 0.02,
  rimMin: 1.6,
  rimMax: 4.2,
  traced: 8,
  byte: 255,
  hex: 16,
  green: 3,
  blue: 5,
  browSlide: 0.35,
  lipMix: 0.35,
  upperLip: 0.7,
  chinKeep: 0.24,
})

type Hex = `#${string}`
type Swatch = { readonly base: Hex; readonly shadow?: Hex; readonly rim?: string }

const spot = "#".concat("000000")
const byte = (n: number) =>
  Math.max(0, Math.min(c.byte, Math.round(n)))
    .toString(c.hex)
    .padStart(2, "0")
const mix = (from: string, to: string, t: number): Hex => {
  const pick = (hex: string) => [1, c.green, c.blue].map((i) => Number.parseInt(hex.slice(i, i + 2), c.hex))
  const [a, b] = [pick(from), pick(to)]
  return `#${a.map((v, i) => byte(v + (b[i]! - v) * t)).join("")}`
}

const formShadow = (name: string) =>
  name === "Under chin" ||
  name === "Nose plane" ||
  name === "Nose shadow" ||
  name.endsWith(" shadow") ||
  name.endsWith(" shade")
const skinShadow = (name: string) =>
  name === "Under chin" ||
  name === "Chin shadow" ||
  name === "Nose plane" ||
  name === "Nose shadow" ||
  name === "Brow shadow" ||
  name === "Lip shadow" ||
  name === "Jaw shadow" ||
  name === "Cheek shadow"
const skinName = (name: string) =>
  name === "Head" || name === "Neck" || name === "Ear" || /palm|finger|thumb|knuckle/.test(name)
const bareLimb = (name: string, fill: Stroke["fill"]) => fill === "paper" && /forearm|shin|upper arm|thigh/.test(name)
const clothName = (name: string) =>
  name === "Chest" || name === "Hips" || name === "Waist" || /sleeve|trouser|skirt|shoe|sole|sock|coat/i.test(name)
const rimmed = (name: string) =>
  name === "Head" || name === "Neck" || name === "Chest" || /sleeve|trouser|skirt/.test(name)

function span(d: string, light: number): number {
  const points = pointsOf(d)
  if (points.length === 0) return 0
  const rad = (light * Math.PI) / f.halfTurn
  const [ax, ay] = [Math.cos(rad), -Math.sin(rad)]
  const proj = points.map(([x, y]) => x * ax + y * ay)
  return Math.max(...proj) - Math.min(...proj)
}

function sideOf(light: number): number {
  return Math.cos((light * Math.PI) / f.halfTurn) >= 0 ? 0 : f.halfTurn
}

function cheekOf(head: string, light: number): string {
  const box = pointsOf(head)
  if (box.length === 0) return ""
  const xs = box.map(([x]) => x)
  const across = Math.max(...xs) - Math.min(...xs)
  if (across < c.min) return ""
  return shadowOf(head, sideOf(light), across * c.cheek)
}

function sharpOf(d: string): string {
  const wide = Math.max(span(d, 0), span(d, f.rightAngle))
  if (wide < c.min) return ""
  const marks = pathIslands(d).filter((island) => {
    const size = Math.max(span(island, 0), span(island, f.rightAngle))
    return size > 1 && size < wide * c.shine
  })
  return marks.length === 0 ? "" : union(marks)
}

function rimOf(d: string, light: number, band: number): string {
  const rad = (light * Math.PI) / f.halfTurn
  const moved = mapped(d, (x, y) => [x - Math.cos(rad) * band, y + Math.sin(rad) * band])
  return combinePaths("subtract", [d, moved], fine)
}

function jawCast(shade: string): string {
  const ys = pointsOf(shade).map(([, y]) => y)
  if (ys.length === 0) return shade
  const top = Math.min(...ys)
  const band = mapped(shade, (x, y) => [x, top + (y - top) * c.chinKeep])
  return band.length > c.traced ? band : shade
}

function browOf(brow: string, head: string, light: number): string {
  const wide = span(brow, f.rightAngle)
  if (wide === 0 || head.length === 0) return ""
  const rad = (light * Math.PI) / f.halfTurn
  const drop = wide * c.brow
  const moved = mapped(brow, (x, y) => [x - Math.cos(rad) * drop * c.browSlide, y + drop])
  const band = combinePaths("union", [brow, moved], fine)
  return band.length === 0 ? "" : within(band, head)
}

function paints(script: Script, look: CharacterSpec["look"]) {
  const skin: Swatch = {
    base: mix(art.skin.base, script.rim, c.skinScene),
    shadow: mix(art.skin.shade, script.shadow, c.skinShade),
    rim: script.rim,
  }
  const shirt: Swatch = {
    base: mix(art.shirt.base, script.base, c.shirtScene),
    shadow: mix(art.shirt.shade, script.shadow, c.shirtShade),
    rim: script.rim,
  }
  const hair = art.hair[look.hairInk]
  const hairShade = "shade" in hair ? hair.shade : undefined
  const hairSwatch: Swatch = {
    base: hair.base,
    ...(hairShade === undefined ? {} : { shadow: mix(hairShade, script.shadow, c.clothShade) }),
    rim: script.rim,
  }
  const cloth = (fill: NonNullable<Stroke["fill"]>): Swatch =>
    fill === "paper"
      ? shirt
      : {
          base: mix(clothArt(fill).base, script.base, c.clothScene),
          shadow: mix(clothArt(fill).shade, script.shadow, c.clothShade),
          rim: script.rim,
        }
  return {
    skin,
    shirt,
    hair: hairSwatch,
    cloth,
    highlight: mix(art.catch, script.rim, c.highlight),
  }
}

function swatch(stroke: Stroke, look: CharacterSpec["look"], paint: ReturnType<typeof paints>): Swatch | undefined {
  const { name, fill } = stroke
  if (fill === undefined || name === "Contour") return undefined
  if (name.startsWith("Hair") || name.startsWith("Helmet")) {
    if (name.includes("strand"))
      return {
        base: look.hairInk === "black" ? art.hair.black.base : paint.highlight,
      }
    return name.startsWith("Helmet") ? paint.cloth("shade") : paint.hair
  }
  if (name === "Iris") return { base: art.iris[look.eyes] }
  if (name === "Iris light") return { base: art.irisDark[look.eyes] }
  if (name === "Pupil" || name === "Mouth") return { base: art.pupil }
  if (name === "Catchlight" || name === "Teeth") return { base: name === "Teeth" ? art.sclera : art.catch }
  if (name === "Sclera") return { base: art.sclera }
  if (name === "Lower lip" || name === "Upper lip" || name === "Tongue")
    return { base: mix(art.lip, paint.skin.base, name === "Upper lip" ? c.lipMix * c.upperLip : c.lipMix) }
  if (name === "Concha" || name === "Ear bowl") return { base: paint.skin.shadow ?? paint.skin.base }
  if (skinName(name) || (fill !== undefined && bareLimb(name, fill))) return paint.skin
  if (clothName(name)) return paint.cloth(fill)
  return undefined
}

function pushRim(out: Stroke[], stroke: Stroke, light: number, colour: string) {
  const wide = span(stroke.d, light)
  if (wide < c.min || !rimmed(stroke.name)) return
  const rim = rimOf(stroke.d, light, Math.min(c.rimMax, Math.max(c.rimMin, wide * c.rim)))
  if (rim.length > c.traced)
    out.push({
      name: `${stroke.name} rim`,
      d: rim,
      fill: "paper",
      color: colour,
    })
}

export function coloured(strokes: readonly Stroke[], spec: CharacterSpec): readonly Stroke[] {
  const script = spec.script === undefined ? undefined : scriptOf(spec.script)
  if (script === undefined) return strokes
  const light = spec.light ?? f.rightAngle
  const paint = paints(script, spec.look)
  const head = strokes.find((stroke) => stroke.name === "Head")?.d ?? ""
  const names = new Set(strokes.map((stroke) => stroke.name))
  const out: Stroke[] = []
  let brows = false
  for (const stroke of strokes) {
    if (stroke.fill === undefined && stroke.stroke !== undefined) out.push({ ...stroke, color: spot })
    else out.push(stroke)
    const drawn = out[out.length - 1]!
    if (drawn.fill === undefined) continue
    if (formShadow(drawn.name)) {
      const chest = strokes.find((each) => each.name === "Chest")
      const shirtFold = drawn.name === "Top shadow" && chest?.fill === "paper"
      const colour = skinShadow(drawn.name)
        ? paint.skin.shadow!
        : shirtFold
          ? paint.shirt.shadow!
          : paint.cloth(drawn.fill === "paper" ? "tone" : (drawn.fill ?? "tone")).shadow!
      const d = drawn.name === "Chin shadow" ? jawCast(drawn.d) : drawn.d
      out[out.length - 1] = { ...drawn, d, color: colour }
      continue
    }
    const chosen = swatch(drawn, spec.look, paint)
    if (chosen === undefined) {
      if (drawn.color === undefined && (drawn.fill === "ink" || drawn.stroke === "ink"))
        out[out.length - 1] = { ...drawn, color: spot }
      continue
    }
    out[out.length - 1] = { ...drawn, color: chosen.base }
    if (drawn.name === "Head" && !brows) {
      brows = true
      for (const brow of strokes) {
        if (brow.name !== "Brow") continue
        const shade = browOf(brow.d, head, light)
        const socket = paint.skin.shadow
        if (shade.length > c.traced && socket !== undefined)
          out.push({
            name: "Brow shadow",
            d: shade,
            fill: "shade",
            color: socket,
          })
      }
    }
    if (drawn.name === "Hair") {
      const shine = shadowOf(drawn.d, light + f.halfTurn, c.rimMin)
      if (shine.length > c.traced)
        out.push({
          name: "Hair rim",
          d: shine,
          fill: "paper",
          color: script.rim,
        })
    }
    if (spec.look.hairInk === "black" && drawn.name.includes("strand")) {
      const shine = sharpOf(drawn.d)
      if (shine.length > c.traced)
        out.push({
          name: "Hair shine",
          d: shine,
          fill: "paper",
          color: paint.highlight,
        })
    }
    if (chosen.shadow === undefined) {
      pushRim(out, drawn, light, chosen.rim ?? script.rim)
      continue
    }
    const covered =
      drawn.name === "Head" ||
      drawn.name === "Neck" ||
      names.has(`${drawn.name} shadow`) ||
      (drawn.name === "Chest" && names.has("Top shadow")) ||
      (drawn.name === "Hips" && (names.has("Seat shadow") || names.has("Skirt shade")))
    const wide = span(drawn.d, light)
    if (drawn.name === "Head" && wide >= c.min && chosen.shadow !== undefined) {
      if (!names.has("Jaw shadow")) {
        const jaw = shadowOf(drawn.d, f.rightAngle, wide * c.jaw)
        if (jaw.length > c.traced)
          out.push({
            name: "Jaw shadow",
            d: jaw,
            fill: "shade",
            color: chosen.shadow,
          })
      }
      const cheek = cheekOf(drawn.d, light)
      if (cheek.length > c.traced)
        out.push({
          name: "Cheek shadow",
          d: cheek,
          fill: "shade",
          color: chosen.shadow,
        })
    }
    if (!covered && wide >= c.min) {
      const shade = shadowOf(drawn.d, light, wide * c.plane)
      if (shade.length > c.traced)
        out.push({
          name: `${drawn.name} cel`,
          d: shade,
          fill: "shade",
          color: chosen.shadow,
        })
      if (wide >= c.min * 2) {
        const fold = shadowOf(drawn.d, light, wide * c.fold)
        if (fold.length > c.traced)
          out.push({
            name: `${drawn.name} fold`,
            d: fold,
            fill: "shade",
            color: mix(chosen.shadow, art.line, c.deep),
          })
      }
    }
    pushRim(out, drawn, light, chosen.rim ?? script.rim)
  }
  return out
}
