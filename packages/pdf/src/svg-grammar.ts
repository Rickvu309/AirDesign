import * as doom from "@airdesign/doom"

type Attributes = Readonly<Record<string, unknown>>
type Test = (value: string) => boolean

export const coordinateMost = 100_000

const numeral = /^[-+]?(?:\d+(?:\.\d+)?|\.\d+)(?:e[-+]?\d+)?$/i
const isNumber: Test = (value) => numeral.test(value) && Math.abs(Number(value)) <= coordinateMost
const isLength: Test = (value) => isNumber(value.replace(/px$/, ""))
const isSize: Test = (value) => isLength(value) && Number.parseFloat(value) >= 0
const isShare: Test = (value) => isNumber(value) && Number(value) >= 0 && Number(value) <= 1
const isPart: Test = (value) => isNumber(value.replace(/%$/, ""))
export const part = (value: string) => Number.parseFloat(value) / (value.endsWith("%") ? 100 : 1)
const isOffset: Test = (value) => isPart(value) && isShare(String(part(value)))
const anything: Test = () => true
const ascii = /^[\t\n\r -~]*$/
export const isAscii: Test = (value) => ascii.test(value)
export const oneOf =
  (...words: readonly string[]): Test =>
  (value) =>
    words.includes(value)

export const listOf = (value: string) => (isAscii(value) ? value.trim().split(/\s*,\s*|\s+/) : [])
const areNumbers = (parts: readonly string[]) => parts.length > 0 && parts.every(isNumber)

const hex = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i
const rgb = /^rgb\((\d{1,3}), ?(\d{1,3}), ?(\d{1,3})\)$/
const words = oneOf("black", "white", "red", "green", "blue", "gray", "grey", "yellow", "orange", "silver")
const isInk: Test = (value) =>
  hex.test(value) ||
  words(value) ||
  (rgb
    .exec(value)
    ?.slice(1)
    .every((part) => Number(part) <= 255) ??
    false)
const link = /^url\(#([\w.-]+)\)$/
export const linked = (value: unknown) => (typeof value === "string" ? link.exec(value)?.[1] : undefined)
const isColor: Test = (value) => value === "none" || value === "currentColor" || isInk(value)

const isDash: Test = (value) =>
  value === "none" || (areNumbers(listOf(value)) && listOf(value).every((part) => Number(part) >= 0))

export const unseen: Readonly<Record<string, Test>> = {
  id: anything,
  class: anything,
  "xml:space": anything,
  enableBackground: anything,
  fontFamily: anything,
  fontSize: anything,
  fontStyle: anything,
  fontWeight: anything,
  textAnchor: anything,
  visibility: oneOf("visible"),
  display: oneOf("inline", "block"),
  mixBlendMode: oneOf("normal"),
  isolation: anything,
  overflow: anything,
  paintOrder: oneOf("normal"),
  vectorEffect: oneOf("none"),
  shapeRendering: oneOf("auto", "geometricPrecision"),
}
const inked: Readonly<Record<string, Test>> = {
  ...unseen,
  fill: (value) => isColor(value) || link.test(value),
  fillRule: oneOf("nonzero", "evenodd"),
  fillOpacity: isShare,
  stroke: isColor,
  strokeWidth: isSize,
  strokeOpacity: isShare,
  strokeLinecap: oneOf("butt", "round", "square"),
  strokeLinejoin: oneOf("miter", "round", "bevel"),
  strokeMiterlimit: (value) => isNumber(value) && Number(value) >= 1,
  strokeDasharray: isDash,
  strokeDashoffset: isSize,
  color: isInk,
}
const styled: Readonly<Record<string, Test>> = { ...inked, clipRule: oneOf("nonzero", "evenodd"), opacity: isShare }
export const placed = { ...styled, transform: isAscii, clipPath: (value: string) => link.test(value) }
export const rooted = {
  ...inked,
  clipRule: oneOf("nonzero", "evenodd"),
  xmlns: anything,
  width: isSize,
  height: isSize,
  viewBox: (value: string) => listOf(value).length === 4 && areNumbers(listOf(value)),
}

const isPoints: Test = (value) => {
  const parts = listOf(value)
  return parts.length >= 4 && parts.length % 2 === 0 && areNumbers(parts)
}
export const shapes: Readonly<Record<string, Readonly<Record<string, Test>>>> = {
  path: { d: (value) => isAscii(value) && !/\.(?!\d)/.test(value) && doom.pathSegments(value, true).length > 0 },
  rect: { x: isLength, y: isLength, width: isSize, height: isSize, rx: isSize, ry: isSize },
  circle: { cx: isLength, cy: isLength, r: isSize },
  ellipse: { cx: isLength, cy: isLength, rx: isSize, ry: isSize },
  line: { x1: isLength, y1: isLength, x2: isLength, y2: isLength },
  polyline: { points: isPoints },
  polygon: { points: isPoints },
}
const ramp = {
  id: anything,
  gradientUnits: oneOf("userSpaceOnUse", "objectBoundingBox"),
  gradientTransform: isAscii,
  spreadMethod: oneOf("pad"),
}
export const ramps: Readonly<Record<string, Readonly<Record<string, Test>>>> = {
  linearGradient: { ...ramp, x1: isPart, y1: isPart, x2: isPart, y2: isPart },
  radialGradient: { ...ramp, cx: isPart, cy: isPart, r: isPart, fx: isPart, fy: isPart },
}
export const stop = { ...unseen, offset: isOffset, stopColor: isInk, stopOpacity: oneOf("1") }

export class NotPlain extends Error {}

export function hold(kept: boolean): asserts kept {
  if (!kept) throw new NotPlain()
}

export function readAll(attributes: Attributes, tests: Readonly<Record<string, Test>>): void {
  for (const [name, value] of Object.entries(attributes))
    hold(Object.hasOwn(tests, name) && typeof value === "string" && tests[name]!(value))
}

const step = /([a-z]+)\(([^()]*)\)\s*(?:,\s*(?=[a-z])|(?=[a-z])|$)/y
const steps: Readonly<Record<string, readonly number[]>> = {
  matrix: [6],
  translate: [1, 2],
  scale: [1, 2],
  rotate: [1, 3],
}

export function matrixOf(value: unknown): doom.Matrix {
  let matrix = doom.identityMatrix
  if (value === undefined) return matrix
  const text = String(value).trim()
  hold(text !== "")
  for (step.lastIndex = 0; step.lastIndex < text.length;) {
    const [, name = "", args = ""] = step.exec(text) ?? []
    const parts = listOf(args)
    hold(Object.hasOwn(steps, name) && steps[name]!.includes(parts.length) && areNumbers(parts))
    const [a = 0, b, c, d = 0, e = 0, f = 0] = parts.map(Number)
    const turn = (a * Math.PI) / 180
    const [sin, cos] = [Math.sin(turn), Math.cos(turn)]
    const [x, y] = [b ?? 0, c ?? 0]
    const next: Readonly<Record<string, doom.Matrix>> = {
      matrix: [a, x, y, d, e, f],
      translate: [1, 0, 0, 1, a, x],
      scale: [a, 0, 0, b ?? a, 0, 0],
      rotate: [cos, sin, -sin, cos, x - cos * x + sin * y, y - sin * x - cos * y],
    }
    matrix = doom.multiplyMatrix(matrix, next[name]!)
  }
  return matrix
}

const inlineStyle = / style="([^"]*)"/g
const styleRule = /^\s*([a-z]+(?:-[a-z]+)*)\s*:(?:[\w\s#%.,+-]|rgb\([\d, ]*\)|url\(#[\w.-]*\))*$/
const unprintable = /[^\t\n\r\u0020-\ud7ff\ue000-\ufffd\u{10000}-\u{10ffff}]/u
const styleNames = { ...styled, stopColor: isInk, stopOpacity: isShare }

export const isPlainText = (text: string) =>
  !unprintable.test(text) &&
  !/\sstyle\s*=/.test(text.replace(inlineStyle, "")) &&
  [...text.matchAll(inlineStyle)].every(([, rules = ""]) =>
    rules.split(";").every((rule) => {
      if (rule.trim() === "") return true
      const name = isAscii(rule) ? styleRule.exec(rule)?.[1] : undefined
      return (
        name !== undefined &&
        Object.hasOwn(
          styleNames,
          name.replace(/-([a-z])/g, (_, letter: string) => letter.toUpperCase()),
        )
      )
    }),
  )
