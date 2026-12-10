import { limits } from "../model/index.js"
import { type PixelSize, rasterSize } from "./raster-size.js"
import { readMarkup, writeMarkup, type MarkupElement, type MarkupNode, type MarkupRefusal } from "./svg-markup.js"
import { utf8Bytes, utf8Text } from "../model/index.js"

export type CleanSvg =
  | { readonly ok: true; readonly bytes: Uint8Array; readonly size: PixelSize }
  | { readonly ok: false; readonly refusal: MarkupRefusal }

type ViewBox = { readonly x: number; readonly y: number; readonly w: number; readonly h: number }

const svgSpace = "http://www.w3.org/2000/svg"
const depth = 256

const shapes = ["path", "rect", "circle", "ellipse", "line", "polyline", "polygon"]
const holders = ["svg", "g", "defs", "symbol", "use", "clipPath", "mask", "pattern", "marker", "switch"]
const paints = ["linearGradient", "radialGradient", "stop", "filter"]
const filterSteps = [
  "feBlend",
  "feColorMatrix",
  "feComponentTransfer",
  "feComposite",
  "feDropShadow",
  "feFlood",
  "feFuncA",
  "feFuncB",
  "feFuncG",
  "feFuncR",
  "feGaussianBlur",
  "feMerge",
  "feMergeNode",
  "feMorphology",
  "feOffset",
]
const lettering = ["text", "tspan", "textPath"]
const elements: ReadonlySet<string> = new Set([
  ...shapes,
  ...holders,
  ...paints,
  ...filterSteps,
  ...lettering,
  "image",
  "style",
])
const worded: ReadonlySet<string> = new Set([...lettering, "style"])

const attributes: ReadonlySet<string> = new Set([
  "id",
  "class",
  "style",
  "transform",
  "fill",
  "fill-opacity",
  "fill-rule",
  "stroke",
  "stroke-width",
  "stroke-linecap",
  "stroke-linejoin",
  "stroke-miterlimit",
  "stroke-dasharray",
  "stroke-dashoffset",
  "stroke-opacity",
  "opacity",
  "clip-path",
  "clip-rule",
  "clipPathUnits",
  "mask",
  "maskUnits",
  "maskContentUnits",
  "filter",
  "filterUnits",
  "primitiveUnits",
  "color",
  "display",
  "visibility",
  "overflow",
  "d",
  "x",
  "y",
  "x1",
  "y1",
  "x2",
  "y2",
  "cx",
  "cy",
  "r",
  "rx",
  "ry",
  "fx",
  "fy",
  "fr",
  "width",
  "height",
  "points",
  "pathLength",
  "viewBox",
  "preserveAspectRatio",
  "gradientUnits",
  "gradientTransform",
  "spreadMethod",
  "offset",
  "stop-color",
  "stop-opacity",
  "patternUnits",
  "patternContentUnits",
  "patternTransform",
  "markerWidth",
  "markerHeight",
  "markerUnits",
  "refX",
  "refY",
  "orient",
  "marker-start",
  "marker-mid",
  "marker-end",
  "href",
  "font-family",
  "font-size",
  "font-weight",
  "font-style",
  "font-stretch",
  "font-variant",
  "text-anchor",
  "dominant-baseline",
  "alignment-baseline",
  "baseline-shift",
  "letter-spacing",
  "word-spacing",
  "text-decoration",
  "dx",
  "dy",
  "rotate",
  "textLength",
  "lengthAdjust",
  "startOffset",
  "method",
  "spacing",
  "side",
  "writing-mode",
  "direction",
  "unicode-bidi",
  "in",
  "in2",
  "result",
  "stdDeviation",
  "flood-color",
  "flood-opacity",
  "operator",
  "k1",
  "k2",
  "k3",
  "k4",
  "values",
  "type",
  "mode",
  "radius",
  "tableValues",
  "slope",
  "intercept",
  "amplitude",
  "exponent",
  "color-interpolation",
  "color-interpolation-filters",
  "mix-blend-mode",
  "isolation",
  "paint-order",
  "vector-effect",
  "shape-rendering",
  "text-rendering",
  "image-rendering",
  "xml:space",
])
const rootSized: ReadonlySet<string> = new Set(["x", "y", "width", "height", "viewBox", "preserveAspectRatio"])

const fragment = /^#[A-Za-z_][\w.:-]*$/
const raster = /^data:image\/(png|jpeg|gif|webp);base64,[A-Za-z0-9+/=\s]*$/
const unseen = /[\u0000-\u0020\u007f]/g
const fragmentRefs = /url\(\s*(['"]?)#[A-Za-z_][\w.:-]*\1\s*\)/gi
const scripted = /javascript:|vbscript:|data:|expression\(|behaviou?r:|-moz-binding/i
const calls = /(?<![A-Za-z-])([A-Za-z-]+)\(/g
const functions: ReadonlySet<string> = new Set([
  "url",
  "rgb",
  "rgba",
  "hsl",
  "hsla",
  "hwb",
  "lab",
  "lch",
  "oklab",
  "oklch",
  "color",
  "calc",
  "min",
  "max",
  "clamp",
  "var",
  "matrix",
  "translate",
  "translatex",
  "translatey",
  "scale",
  "scalex",
  "scaley",
  "rotate",
  "skewx",
  "skewy",
  "blur",
  "drop-shadow",
  "brightness",
  "contrast",
  "grayscale",
  "hue-rotate",
  "invert",
  "opacity",
  "saturate",
  "sepia",
])

function onlyFragments(value: string): boolean {
  if (value.includes("\\") || scripted.test(value.replace(unseen, ""))) return false
  if ([...value.matchAll(calls)].some((found) => !functions.has(found[1]!.toLowerCase()))) return false
  return !/url\(/i.test(value.replace(fragmentRefs, ""))
}

function safeSheet(css: string): boolean {
  if (css.includes("<") || !onlyFragments(css)) return false
  const rules = [...css.matchAll(/@([\w-]*)/g)].map((found) => found[1]!.toLowerCase())
  return rules.every((rule) => rule === "media")
}

class Unsafe extends Error {}
class Oversize extends Error {}

type Embedded = { pixels: number }

const base64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/"
const base64Values: ReadonlyMap<string, number> = new Map([...base64].map((letter, value) => [letter, value]))

function embeddedSize(target: string): PixelSize | null {
  const letters = target.slice(target.indexOf(",") + 1).replace(/[\s=]/g, "")
  const bytes = new Uint8Array(Math.floor((letters.length * 3) / 4))
  let held = 0
  let bits = 0
  let at = 0
  for (const letter of letters) {
    held = ((held << 6) | (base64Values.get(letter) ?? 0)) & 0xffffff
    bits += 6
    if (bits < 8) continue
    bits -= 8
    bytes[at++] = (held >> bits) & 0xff
  }
  return rasterSize(bytes)
}

function measured(target: string, embedded: Embedded): string | undefined {
  const size = embeddedSize(target)
  if (size === null) return undefined
  embedded.pixels += size.width * size.height
  if (embedded.pixels > limits.pixels) throw new Oversize()
  return target
}

function kept(element: string, name: string, value: string, embedded: Embedded): string | undefined {
  const local = name === "xlink:href" ? "href" : name
  if (!attributes.has(local)) return undefined
  if (local === "href") {
    const target = value.trim()
    if (fragment.test(target)) return target
    return element === "image" && raster.test(target) ? measured(target, embedded) : undefined
  }
  if (local === "style") return safeSheet(value) ? value : undefined
  return onlyFragments(value) ? value : undefined
}

function rebuilt(element: MarkupElement, embedded: Embedded): MarkupElement | undefined {
  if (!elements.has(element.name)) return undefined
  const seen = new Set<string>()
  const attributes = element.attributes.flatMap(([name, value]): (readonly [string, string])[] => {
    const local = name === "xlink:href" ? "href" : name
    const clean = seen.has(local) ? undefined : kept(element.name, name, value, embedded)
    if (clean === undefined) return []
    seen.add(local)
    return [[local, clean]]
  })
  if (element.name === "style") {
    const sheet = element.children.map((child) => ("text" in child ? child.text : "")).join("")
    if (element.children.some((child) => !("text" in child)) || !safeSheet(sheet)) throw new Unsafe()
    return { name: "style", attributes: [], children: sheet === "" ? [] : [{ text: sheet }] }
  }
  const children = element.children.flatMap((child): MarkupNode[] => {
    if ("text" in child) return worded.has(element.name) ? [child] : []
    const made = rebuilt(child, embedded)
    return made === undefined ? [] : [made]
  })
  return { name: element.name, attributes, children }
}

const referenceHops = 16
const paintOnly: ReadonlySet<string> = new Set([...paints, ...filterSteps])
const urlTargets = /url\(\s*['"]?#([A-Za-z_][\w.:-]*)/gi
const simpleSelector = /^[\w-]*(?:[.#][\w-]+)*$/
const selectorParts = /^[\w-]+|[.#][\w-]+/g

function uncommented(css: string): string {
  const kept: string[] = []
  let from = 0
  for (let open = css.indexOf("/*"); open !== -1; open = css.indexOf("/*", from)) {
    const close = css.indexOf("*/", open + 2)
    if (close === -1) break
    kept.push(css.slice(from, open))
    from = close + 2
  }
  kept.push(css.slice(from))
  return kept.join("")
}

function sheetRules(css: string): (readonly [string, string])[] {
  const rules: (readonly [string, string])[] = []
  let last = 0
  let selector: string | undefined
  for (let at = 0; at < css.length; at += 1) {
    const char = css[at]
    if (char !== "{" && char !== "}") continue
    if (char === "{") selector = css.slice(last, at)
    else if (selector !== undefined) {
      rules.push([selector, css.slice(last, at)])
      selector = undefined
    }
    last = at + 1
  }
  return rules
}

const elementsIn = (element: MarkupElement): MarkupElement[] =>
  element.children.flatMap((child) => ("text" in child ? [] : [child]))

function referenced(name: string, value: string): readonly string[] {
  if (name === "href") return fragment.test(value) ? [value.slice(1)] : []
  return [...value.matchAll(urlTargets)].map((found) => found[1]!)
}

function vertices(element: MarkupElement): number {
  return Math.max(1, (attribute(element, "d") ?? attribute(element, "points") ?? "").match(/[\d.]+/g)?.length ?? 1)
}

function selectorKeys(selector: string): readonly string[] {
  const trimmed = selector.trim()
  return trimmed === "" || !simpleSelector.test(trimmed) ? ["*"] : (trimmed.match(selectorParts) ?? ["*"])
}

function elementKeys(element: MarkupElement): readonly string[] {
  const id = attribute(element, "id")
  const marks = (attribute(element, "class") ?? "").split(/\s+/).filter((mark) => mark !== "")
  return ["*", element.name, ...marks.map((mark) => `.${mark}`), ...(id === undefined ? [] : [`#${id}`])]
}

function sheetTargets(styles: readonly MarkupElement[]): Map<string, Set<string>> {
  const targets = new Map<string, Set<string>>()
  for (const style of styles)
    for (const child of style.children) {
      if (!("text" in child)) continue
      for (const [selectors, body] of sheetRules(uncommented(child.text))) {
        const ids = referenced("style", body)
        if (ids.length === 0) continue
        for (const key of selectors.split(",").flatMap(selectorKeys)) {
          const held = targets.get(key) ?? new Set<string>()
          ids.forEach((id) => held.add(id))
          targets.set(key, held)
        }
      }
    }
  return targets
}

type Drawn = { readonly drawn: number; readonly hops: number }
type SheetDrawn = Drawn & { readonly marks: number }

function boundDrawing(root: MarkupElement): void {
  const styles: MarkupElement[] = []
  const ids = new Map<string, MarkupElement>()
  const visit = (element: MarkupElement) => {
    if (element.name === "style") styles.push(element)
    const id = attribute(element, "id")
    if (id !== undefined && !ids.has(id)) ids.set(id, element)
    elementsIn(element).forEach(visit)
  }
  visit(root)
  const sheet = sheetTargets(styles)
  const known = new Map<MarkupElement, Drawn | "open">()
  const keyed = new Map<string, SheetDrawn | "open">()
  const target = (id: string) => {
    const found = ids.get(id)
    return found === undefined || paintOnly.has(found.name) ? undefined : found
  }
  const through = (id: string, hops: number, times: number, markerTimes: number): Drawn => {
    const found = target(id)
    if (found === undefined) return { drawn: 0, hops: 0 }
    const inner = count(found, hops + 1)
    return { drawn: inner.drawn * (found.name === "marker" ? markerTimes : times), hops: inner.hops + 1 }
  }
  const bySheet = (key: string, hops: number): SheetDrawn => {
    const was = keyed.get(key)
    if (was === "open" || hops + (was?.hops ?? 0) > referenceHops) throw new Oversize()
    if (was !== undefined) return was
    keyed.set(key, "open")
    let drawn = 0
    let marks = 0
    let deepest = 0
    for (const id of sheet.get(key) ?? []) {
      const found = target(id)
      if (found === undefined) continue
      const inner = count(found, hops + 1)
      if (found.name === "marker") marks += inner.drawn
      else drawn += inner.drawn
      deepest = Math.max(deepest, inner.hops + 1)
      if (drawn + marks > limits.svgDrawn) throw new Oversize()
    }
    const made = { drawn, marks, hops: deepest }
    keyed.set(key, made)
    return made
  }
  const count = (element: MarkupElement, hops: number): Drawn => {
    const was = known.get(element)
    if (was === "open" || hops + (was?.hops ?? 0) > referenceHops) throw new Oversize()
    if (was !== undefined) return was
    known.set(element, "open")
    let drawn = 1
    let deepest = 0
    const add = (found: Drawn) => {
      drawn += found.drawn
      deepest = Math.max(deepest, found.hops)
      if (drawn > limits.svgDrawn) throw new Oversize()
    }
    for (const child of elementsIn(element)) add(count(child, hops))
    for (const [name, value] of element.attributes)
      for (const id of referenced(name, value)) add(through(id, hops, 1, vertices(element)))
    for (const key of elementKeys(element)) {
      if (!sheet.has(key)) continue
      const found = bySheet(key, hops)
      add({ drawn: found.drawn + found.marks * vertices(element), hops: found.hops })
    }
    known.set(element, { drawn, hops: deepest })
    return { drawn, hops: deepest }
  }
  count(root, 0)
}

const units: Readonly<Record<string, number>> = {
  "": 1,
  px: 1,
  pt: 4 / 3,
  pc: 16,
  in: 96,
  cm: 96 / 2.54,
  mm: 96 / 25.4,
  q: 96 / 101.6,
}

function length(value: string | undefined): number | undefined {
  const found = /^([+]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?)\s*([a-z]*)$/i.exec((value ?? "").trim())
  const unit = found === null ? undefined : units[found[2]!.toLowerCase()]
  const pixels = found === null || unit === undefined ? Number.NaN : Number(found[1]) * unit
  return Number.isFinite(pixels) && pixels > 0 ? pixels : undefined
}

function viewBoxOf(value: string | undefined): ViewBox | undefined {
  const numbers = (value ?? "")
    .trim()
    .split(/[\s,]+/)
    .map(Number)
  if (numbers.length !== 4 || !numbers.every(Number.isFinite)) return undefined
  const [x, y, w, h] = numbers as [number, number, number, number]
  return w > 0 && h > 0 ? { x, y, w, h } : undefined
}

const attribute = (element: MarkupElement, name: string) => element.attributes.find(([each]) => each === name)?.[1]

function frame(root: MarkupElement): { readonly size: PixelSize; readonly view: ViewBox } | undefined {
  const asked = viewBoxOf(attribute(root, "viewBox"))
  const width = length(attribute(root, "width"))
  const height = length(attribute(root, "height"))
  const view = asked ?? (width !== undefined && height !== undefined ? { x: 0, y: 0, w: width, h: height } : undefined)
  if (view === undefined) return undefined
  const scale =
    width !== undefined && height !== undefined
      ? Math.min(width / view.w, height / view.h)
      : width !== undefined
        ? width / view.w
        : height !== undefined
          ? height / view.h
          : 1
  const size = { width: Math.max(1, Math.round(view.w * scale)), height: Math.max(1, Math.round(view.h * scale)) }
  return { size, view }
}

const num = (value: number) => String(Math.round(value * 1000) / 1000)

function written(root: MarkupElement, size: PixelSize, view: ViewBox): Uint8Array {
  const sized: MarkupElement = {
    name: "svg",
    attributes: [
      ["xmlns", svgSpace],
      ["width", num(size.width)],
      ["height", num(size.height)],
      ["viewBox", [view.x, view.y, view.w, view.h].map(num).join(" ")],
      ...root.attributes.filter(([name]) => !rootSized.has(name) && name !== "xmlns"),
    ],
    children: root.children,
  }
  return utf8Bytes(writeMarkup(sized))
}

function parsed(bytes: Uint8Array): MarkupElement | MarkupRefusal {
  if (bytes.byteLength > limits.svgBytes) return "size"
  const text = utf8Text(bytes)
  if (text === null) return "type"
  const root = readMarkup(text, { elements: limits.svgElements, depth })
  if (typeof root === "string") return root
  const space = attribute(root, "xmlns")
  return root.name === "svg" && (space === undefined || space === svgSpace) ? root : "type"
}

export function cleanSvg(bytes: Uint8Array): CleanSvg {
  const root = parsed(bytes)
  if (typeof root === "string") return { ok: false, refusal: root }
  let clean: MarkupElement | undefined
  try {
    clean = rebuilt(root, { pixels: 0 })
    if (clean !== undefined) boundDrawing(clean)
  } catch (error) {
    if (error instanceof Unsafe) return { ok: false, refusal: "type" }
    if (error instanceof Oversize) return { ok: false, refusal: "size" }
    throw error
  }
  const shaped = frame(root)
  if (clean === undefined || shaped === undefined) return { ok: false, refusal: "type" }
  return { ok: true, bytes: written(clean, shaped.size, shaped.view), size: shaped.size }
}

export function svgToInk(
  bytes: Uint8Array,
  ink: { readonly x: number; readonly y: number; readonly w: number; readonly h: number },
  drawn: PixelSize,
): Uint8Array {
  const root = parsed(bytes)
  const shaped = typeof root === "string" ? undefined : frame(root)
  if (typeof root === "string" || shaped === undefined) return bytes
  const { size, view } = shaped
  const across = view.w / drawn.width
  const down = view.h / drawn.height
  const cut = { x: view.x + ink.x * across, y: view.y + ink.y * down, w: ink.w * across, h: ink.h * down }
  const scale = size.width / view.w
  const fitted = { width: Math.max(1, Math.round(cut.w * scale)), height: Math.max(1, Math.round(cut.h * scale)) }
  return written(root, fitted, cut)
}
