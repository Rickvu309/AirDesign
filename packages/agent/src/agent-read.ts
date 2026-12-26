import {
  type Box,
  type Color,
  type Effect,
  type Doom,
  type End,
  type Geometry,
  type ImagePaint,
  type KeptProp,
  type Layout,
  type Node,
  type NodeId,
  type Paint,
  type Props,
  type Para,
  type Sides,
  type Span,
  type Text,
  adjustOf,
  embeddedPng,
  layerKind,
  limits,
  childrenOf,
  cropSides,
  descendantsOf,
  handOf,
  isLaidOut,
  isLive,
  paintedFace,
  parentOf,
  propOf,
  slidesOf,
  textToMarkdown,
  uniformAlign,
  uniformColor,
} from "@airdesign/doom"
import { valuesNote, verbatim } from "@airdesign/taste"

import { layoutChecked } from "./budget.js"
import { colorWords } from "./color-words.js"
import { turns } from "./hand-back.js"
import { rangeWords } from "./range-words.js"

type Line = Extract<Geometry, { kind: "line" }>
type Preset = Extract<Geometry, { kind: "preset" }>

const num = (value: number) => String(Number(value.toPrecision(12)))
const iconWords = (name: string) => (name.startsWith("lucide/") ? name.slice("lucide/".length) : name)

function adjustWords(geometry: Preset): readonly string[] {
  const named = Object.entries(adjustOf(geometry.name, geometry.adjust))
  if (geometry.adjust === undefined || named.length === 0) return []
  return [`adjust=${named.map(([name, value]) => `${name}:${num(value)}`).join(",")}`]
}

function fitWords(paint: ImagePaint): string {
  if (paint.fit === "fit") return ""
  if (paint.fit !== "crop" || paint.crop === undefined) return `/${paint.fit}`
  const { left, top, right, bottom } = cropSides(paint.crop)
  return `/crop(${[left, top, right, bottom].map(num).join(",")})`
}

const spotWords = (name: string, spot: { readonly x: number; readonly y: number } | undefined) =>
  spot === undefined ? "" : `/${name}(${num(spot.x)},${num(spot.y)})`

function oneWords(paint: Paint): string {
  if (paint.kind === "solid") return colorWords(paint.color)
  if (paint.kind === "image")
    return `image:${embeddedPng(paint.asset) ? "embedded" : paint.asset}${fitWords(paint)}${paint.recolor === undefined ? "" : `/recolor(${colorWords(paint.recolor)})`}`
  const colors = paint.stops.map((stop) => colorWords(stop.color)).join(">")
  const last = paint.stops.length - 1
  const even = paint.stops.every((stop, at) => stop.at === at / last)
  const placed = even ? "" : `/stops(${paint.stops.map((stop) => num(stop.at)).join(",")})`
  const fades = paint.stops.some(({ opacity = 1 }) => opacity < 1)
    ? `/opacities(${paint.stops.map(({ opacity = 1 }) => num(opacity)).join(",")})`
    : ""
  if (paint.shape === "linear") return `gradient(${colors}@${num(paint.angle)})${placed}${fades}`
  return `radial(${colors})${placed}${fades}${spotWords("center", paint.center)}${spotWords("radius", paint.radius)}`
}

const fadeWords = (paint: Paint) => (paint.opacity === undefined || paint.opacity === 1 ? "" : `@${num(paint.opacity)}`)

export function paintWords(paints: readonly Paint[]): string {
  return paints
    .filter((paint) => paint.visible !== false)
    .map((paint) => `${oneWords(paint)}${fadeWords(paint)}`)
    .join(",")
}

const sidesWords = (sides: Sides) =>
  sides.t === sides.r && sides.r === sides.b && sides.b === sides.l
    ? num(sides.t)
    : `${num(sides.t)},${num(sides.r)},${num(sides.b)},${num(sides.l)}`

const scaleWords = (scale: Extract<Layout, { mode: "plot" }>["x"]) =>
  scale.kind === "band" ? `band:${String(scale.count)}` : `linear:${num(scale.min)}..${num(scale.max)}`

type Track = Extract<Layout, { mode: "grid" }>["columns"][number]

const trackWord = (track: Track) =>
  track === "hug" ? "hug" : "fr" in track ? `${num(track.fr)}fr` : `${num(track.px)}px`

const trackWords = (tracks: readonly Track[]) =>
  tracks.every((track) => trackWord(track) === "1fr") ? String(tracks.length) : tracks.map(trackWord).join(",")

function layoutWords(layout: Layout): readonly string[] {
  if (layout.mode === "none") return []
  if (layout.mode === "grid") {
    const padding = sidesWords(layout.padding)
    return [
      `layout=grid`,
      `columns=${trackWords(layout.columns)}`,
      `rows=${trackWords(layout.rows)}`,
      `gap=${num(layout.gap)}`,
      ...(padding === "0" ? [] : [`padding=${padding}`]),
    ]
  }
  const padding = sidesWords(layout.padding)
  if (layout.mode === "plot")
    return [
      "layout=plot",
      `x=${scaleWords(layout.x)}`,
      `y=${scaleWords(layout.y)}`,
      ...(padding === "0" ? [] : [`padding=${padding}`]),
    ]
  if (layout.mode === "graph")
    return [
      "layout=graph",
      `direction=${layout.direction}`,
      `arrange=${layout.arrange}`,
      `gap=${num(layout.gap)}`,
      `rankGap=${num(layout.rankGap)}`,
      ...(padding === "0" ? [] : [`padding=${padding}`]),
    ]
  return [
    `layout=${layout.mode}`,
    `gap=${num(layout.gap)}`,
    ...(padding === "0" ? [] : [`padding=${padding}`]),
    ...(layout.wrap === true ? ["wrap"] : []),
  ]
}

function placedWords(layout: Layout | undefined, sizing: Props["sizing"] | undefined): readonly string[] {
  const flow = layout?.mode === "row" || layout?.mode === "column" ? layout : undefined
  return [
    ...(flow === undefined || flow.align === "top-left" ? [] : [`align=${flow.align}`]),
    ...(sizing === undefined || (sizing.w === "fixed" && sizing.h === "fixed")
      ? []
      : [`sizing=${sizing.w},${sizing.h}`]),
  ]
}

const shadowWords = (shadow: Extract<Effect, { kind: "dropShadow" | "innerShadow" }>) =>
  `${shadow.kind}=${colorWords(shadow.color)},${num(shadow.x)},${num(shadow.y)},${num(shadow.blur)},${num(shadow.spread)}${shadow.opacity === undefined ? "" : `@${num(shadow.opacity)}`}`

const effectWords = (effect: Effect) =>
  "radius" in effect
    ? `${effect.kind === "layerBlur" ? "blur" : effect.kind}=${num(effect.radius)}`
    : shadowWords(effect)

const strokeSideWords = (sides: Partial<Sides>) =>
  [sides.t, sides.r, sides.b, sides.l].map((side) => num(side ?? 0)).join(",")

const limitKeys = ["minW", "maxW", "minH", "maxH"] as const

function placeWords(doom: Doom, node: Node, boxes: ReadonlyMap<NodeId, Box> | undefined): string | undefined {
  const solved = boxes?.get(node.id)
  const box = solved ?? propOf(node, "box")
  if (box === undefined) return undefined
  const above = parentOf(node)
  const parent = above == null ? undefined : doom.nodes.get(above.id)
  const free = solved !== undefined || parent === undefined || !isLaidOut(parent)
  const size = `${num(box.w)}x${num(box.h)}`
  const turned = box.rotation === 0 ? "" : ` r=${num(box.rotation)}`
  const flipped = box.flipH || box.flipV ? ` flip=${box.flipH ? "h" : ""}${box.flipV ? "v" : ""}` : ""
  return `${free ? `@${num(box.x)},${num(box.y)} ` : ""}${size}${turned}${flipped}`
}

function looksOf(node: Node, detail: boolean): readonly string[] {
  const out: string[] = []
  const name = propOf(node, "name")
  const fills = propOf(node, "fills")
  const strokes = propOf(node, "strokes")
  const stroke = propOf(node, "stroke")
  const radius = propOf(node, "radius")
  const effects = propOf(node, "effects")
  const opacity = propOf(node, "opacity")
  const text = propOf(node, "text")
  const geometry = propOf(node, "geometry")
  if (name !== undefined) out.push(`name=${verbatim(name)}`)
  if (fills !== undefined && fills.length > 0) out.push(`fill=${paintWords(fills)}`)
  if (strokes !== undefined && strokes.length > 0) out.push(`stroke=${paintWords(strokes)}`)
  if (stroke !== undefined && strokes !== undefined && strokes.length > 0) out.push(`strokeWidth=${num(stroke.weight)}`)
  if (stroke !== undefined && stroke.dash !== "solid" && strokes !== undefined && strokes.length > 0)
    out.push(`dash=${stroke.dash}`)
  if (stroke?.sides !== undefined && strokes !== undefined && strokes.length > 0)
    out.push(`strokeSides=${strokeSideWords(stroke.sides)}`)
  if (radius !== undefined && radius !== 0)
    out.push(`radius=${typeof radius === "number" ? num(radius) : radius.map(num).join(",")}`)
  if (typeof effects === "string") out.push(`effect=${effects}`)
  else if (effects !== undefined) out.push(...effects.map(effectWords))
  if (opacity !== undefined && opacity !== 1) out.push(`opacity=${num(opacity)}`)
  if (propOf(node, "hidden") === true) out.push("hidden")
  if (propOf(node, "locked") === true) out.push("locked")
  if (propOf(node, "mask") === true) out.push("mask")
  if (propOf(node, "clip") === true) out.push("clip")
  const link = propOf(node, "link")
  if (link !== undefined) out.push(`link=${verbatim(link)}`)
  const layout = propOf(node, "layout")
  if (layout !== undefined && node.type === "frame") out.push(...layoutWords(layout))
  const sizing = propOf(node, "sizing")
  if (detail) out.push(...placedWords(layout, sizing))
  for (const key of limitKeys) if (sizing?.[key] !== undefined) out.push(`${key}=${num(sizing[key])}`)
  const cell = propOf(node, "cell")
  if (cell !== undefined)
    out.push(
      `cell=${String(cell.row)},${String(cell.col)}${cell.rowSpan === undefined && cell.colSpan === undefined ? "" : `/${String(cell.rowSpan ?? 1)}x${String(cell.colSpan ?? 1)}`}`,
    )
  if (text !== undefined) out.push(...textRead(text).looks)
  if (geometry?.kind === "ellipse") out.push("shape=ellipse")
  if (geometry?.kind === "preset") out.push(`shape=${geometry.name}`, ...adjustWords(geometry))
  if (geometry?.kind === "icon") out.push(`icon=${iconWords(geometry.name)}`)
  if (geometry?.kind === "path") {
    out.push(`fillStroke=${String(geometry.fillStroke === true)}`)
    if (detail) out.push(`d=${verbatim(geometry.d)}`)
  }
  if (geometry?.kind === "line") out.push(...lineWords(geometry))
  const kept = keptWords(node)
  if (kept !== undefined) out.push(`kept=${kept}`)
  if (text !== undefined) out.push(textRead(text).shown)
  return out
}

function textLooks(text: Text, color: Color | undefined): readonly string[] {
  const out = [`style=${text.style}`, `resize=${text.resize}`]
  if (text.padding !== undefined) out.push(`padding=${sidesWords(text.padding)}`)
  const align = uniformAlign(text)
  if (align !== undefined && align !== "left") out.push(`align=${align}`)
  if (color !== undefined && colorWords(color) !== "text") out.push(`color=${colorWords(color)}`)
  out.push(...overrideWords(text), ...rangeWords(text))
  if (text.alignV !== "top") out.push(`alignV=${text.alignV}`)
  const before = uniformPara(text, "spaceBefore")
  const after = uniformPara(text, "spaceAfter")
  if (before !== undefined && before !== 0) out.push(`spaceBefore=${num(before)}`)
  if (after !== undefined && after !== 0) out.push(`spaceAfter=${num(after)}`)
  return out
}

type TextRead = {
  readonly looks: readonly string[]
  readonly color: Color | undefined
  readonly words: string
  readonly shown: string
}

const charsHeld = 4 * limits.elements * limits.valueBytes
let textReads = new WeakMap<Text, TextRead>()
let held = 0

export function textRead(text: Text): TextRead {
  const known = textReads.get(text)
  if (known !== undefined) return known
  const color = uniformColor(text)
  const words = textToMarkdown(text)
  const read = { looks: textLooks(text, color), color, words, shown: `text=${verbatim(words)}` }
  held += words.length + read.shown.length
  if (held > charsHeld) {
    textReads = new WeakMap()
    held = words.length + read.shown.length
  }
  textReads.set(text, read)
  return read
}

export const keptNames = {
  text: "text",
  fills: "fill",
  strokes: "stroke",
  hidden: "hidden",
  opacity: "opacity",
  motion: "motion",
} as const satisfies { readonly [P in KeptProp]: string }

function keptWords(node: Node): string | undefined {
  const fields = Object.keys(handOf(node)).flatMap((field) => {
    const prop = field.split(".")[0]!
    return Object.hasOwn(keptNames, prop) ? [keptNames[prop as KeptProp]] : []
  })
  return fields.length === 0 ? undefined : [...new Set(fields)].join(",")
}

const propsShown = 800
const blockShown = 80

const inert = (words: string) =>
  words.replace(
    /[\u0000-\u001f\u007f-\u009f\u2028\u2029]/gu,
    (char) => `\\u${char.charCodeAt(0).toString(16).padStart(4, "0")}`,
  )

function blockWords(doom: Doom, node: Node): readonly string[] {
  const origin = propOf(node, "origin")
  if (origin === undefined) return []
  const props = inert(verbatim(origin.props))
  const shown = props.length <= propsShown ? props : `get({ target: ${verbatim(node.id)} }).origin.props`
  const name = inert(origin.block)
  return [
    `block=${name.length <= blockShown && !/\s/u.test(name) ? name : verbatim(name.slice(0, blockShown))}`,
    `props=${shown}`,
    `(its layers draw from props: change its data with update({ target: ${verbatim(node.id)}, props }))`,
    ...[valuesNote(doom, node.id)].flatMap((note) => (note === undefined ? [] : [note])),
  ]
}

const sideWords = { t: "top", r: "right", b: "bottom", l: "left", c: "center" } as const

function shownArrow(name: string, arrow: Line["arrows"][number]): readonly string[] {
  if (arrow === "none") return []
  if (name === "arrow" && arrow === "arrow") return ["arrow"]
  return [`${name}=${arrow}`]
}

function lineWords(line: Line): readonly string[] {
  const end = (name: string, at: End) => {
    if (!("node" in at)) return [`${name}=${num(at.x)},${num(at.y)}`]
    const along = Number((at.along ?? 0.5).toFixed(2))
    return [`${name}=${at.node}:${sideWords[at.site]}${along === 0.5 ? "" : `@${along}`}`]
  }
  return [
    ...end("from", line.start),
    ...end("to", line.end),
    ...(line.route === "straight" ? [] : [`route=${line.route}`]),
    ...(line.route === "elbow" && line.channels?.length === 1 ? [`lane=${String(line.channels[0]!.at)}`] : []),
    ...(line.labelAt === undefined ? [] : [`labelAt=${num(line.labelAt)}`]),
    ...(line.gap === undefined ? [] : [`gap=${num(line.gap)}`]),
    ...shownArrow("startArrow", line.arrows[0]),
    ...shownArrow("arrow", line.arrows[1]),
  ]
}

function uniformPara<K extends keyof Para>(text: Text, key: K): Para[K] | undefined {
  const first = text.paras[0]?.[key]
  return text.paras.every((para) => para[key] === first) ? first : undefined
}

function faceWords(font: string | undefined, bold: boolean | undefined): readonly string[] {
  if (font === undefined) return bold === undefined ? [] : [`weight=${bold ? "Bold" : "Regular"}`]
  const painted = paintedFace(font, 400, bold)
  const resting = bold === undefined && painted.family === font
  return [`font=${verbatim(painted.family)}`, ...(resting ? [] : [`weight=${painted.name}`])]
}

function overrideWords(text: Text): readonly string[] {
  const same = <K extends keyof Span>(key: K): Span[K] | undefined => {
    const first = text.spans[0]?.[key]
    return first !== undefined && text.spans.every((span) => span[key] === first) ? first : undefined
  }
  const size = same("size")
  const font = same("font")
  const bold = same("bold")
  const tracking = same("tracking")
  const letterCase = same("case")
  const line = text.paras[0]?.lineHeight
  return [
    ...(text.language === undefined ? [] : [`language=${text.language}`]),
    ...(size === undefined ? [] : [`size=${num(size)}`]),
    ...faceWords(font, bold),
    ...(tracking === undefined ? [] : [`letterSpacing=${num(tracking)}`]),
    ...(letterCase === undefined ? [] : [`case=${letterCase}`]),
    ...(same("underline") === true ? ["underline"] : []),
    ...(same("strike") === true ? ["strike"] : []),
    ...(line !== undefined && text.paras.every((para) => para.lineHeight === line) ? [`lineHeight=${num(line)}`] : []),
  ]
}

function lineOf(
  doom: Doom,
  node: Node,
  depth: number,
  boxes: ReadonlyMap<NodeId, Box> | undefined,
  detail: NodeId | undefined,
): string {
  const role = propOf(node, "role")
  const kind = `${layerKind(node)}${role === undefined ? "" : `:${role}`}`
  const place = placeWords(doom, node, boxes)
  return `${"  ".repeat(depth)}${[node.id, kind, ...(place === undefined ? [] : [place]), ...looksOf(node, node.id === detail), ...blockWords(doom, node)].join(" ")}`
}

function walk(
  doom: Doom,
  node: Node,
  depth: number,
  boxes: ReadonlyMap<NodeId, Box> | undefined,
  out: string[],
  detail: NodeId | undefined,
): void {
  const waiting = [{ node, depth }]
  for (let at = waiting.pop(); at !== undefined; at = waiting.pop()) {
    out.push(lineOf(doom, at.node, at.depth, boxes, detail))
    const kids = childrenOf(doom, at.node.id)
    for (let kid = kids.length - 1; kid >= 0; kid -= 1) waiting.push({ node: kids[kid]!, depth: at.depth + 1 })
  }
}

function slideLine(node: Node): string {
  const name = propOf(node, "name")
  const fills = propOf(node, "fills")
  const notes = propOf(node, "notes")
  const transition = propOf(node, "transition")
  const group = parentOf(node)?.id
  return [
    "slide",
    node.id,
    ...(name === undefined ? [] : [verbatim(name)]),
    ...(propOf(node, "hidden") === true ? ["hidden"] : []),
    ...(propOf(node, "skipped") === true ? ["skipped"] : []),
    ...(transition === undefined ? [] : [`transition=${transition.kind}/${String(transition.ms)}`]),
    ...(fills !== undefined && fills.length > 0 ? [`fill=${paintWords(fills)}`] : []),
    ...(notes === undefined || notes.chars === "" ? [] : [`notes=${verbatim(notes.chars)}`]),
    ...(group === undefined ? [] : [`group=${group}`]),
  ].join(" ")
}

export const textWork = (text: Text): number =>
  1 +
  Math.floor(
    (text.chars.length + layoutChecked.stepsPerLine * (text.paras.length + text.spans.length)) /
      layoutChecked.stepsPerLayer,
  )

export async function wordsAhead(doom: Doom, slides: readonly NodeId[]): Promise<void> {
  const turn = turns(layoutChecked.turn)
  for (const slide of slides)
    for (const node of descendantsOf(doom, slide)) {
      const text = propOf(node, "text")
      if (text === undefined || textReads.has(text)) continue
      textRead(text)
      turn.spend(textWork(text))
      await turn.give()
    }
}

export function readForAgent(
  doom: Doom,
  slides: readonly NodeId[] | "all",
  boxes?: ReadonlyMap<NodeId, Box>,
  detail?: NodeId,
): string {
  const out: string[] = []
  const wanted = slides === "all" ? slidesOf(doom).map((slide) => slide.id) : slides
  for (const id of wanted) {
    const slide = doom.nodes.get(id)
    if (!isLive(slide) || slide.type !== "slide") {
      out.push(`${id} missing`)
      continue
    }
    out.push(slideLine(slide))
    for (const child of childrenOf(doom, slide.id)) walk(doom, child, 1, boxes, out, detail)
  }
  return out.join("\n")
}
