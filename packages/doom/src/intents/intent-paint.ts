import {
  boolean,
  colorMatching,
  colorVars,
  embeddedPngLimits,
  finite,
  type IntentColor,
  type IntentGradient,
  type IntentPaint,
  limits,
  list,
  literal,
  matching,
  object,
  readAngle,
  type Reader,
  refined,
  words,
} from "../model/index.js"

const tint = /^[+-](?:100|[1-9][0-9]?)$/
const isTinted = (text: string) =>
  colorVars.some((name) => text === name || (text.startsWith(name) && tint.test(text.slice(name.length))))
export const readColor = colorMatching({ test: isTinted }, 16, { code: "theme-color" }) as Reader<IntentColor>
export const imageFits = ["fill", "fit", "tile"] as const
export const gradientMost = 16
const readOpacity = { opacity: finite(0, 1) }
const readGradient: Reader<IntentGradient> = refined(
  object(
    { gradient: list(readColor, gradientMost, 2) },
    { stops: list(finite(0, 1), gradientMost, 2), angle: readAngle, radial: boolean, ...readOpacity },
  ),
  ({ gradient, stops }) =>
    stops === undefined ||
    (stops.length === gradient.length && stops.every((at, index) => index === 0 || at >= stops[index - 1]!)),
  "stops",
  { code: "gradient-stops" },
)
const imageAddress = words(limits.address, 1)
const dataImage = words(embeddedPngLimits.chars, 1)
const readImage: Reader<string> = (raw) =>
  typeof raw === "string" && raw.startsWith("data:") ? dataImage(raw) : imageAddress(raw)
const seeThrough = matching(/^#[0-9a-fA-F]{8}$/, 9, { code: "fill" })
const readFaded: Reader<IntentPaint> = (raw) => {
  const hex = seeThrough(raw)
  return {
    color: readColor(hex.slice(0, 7)),
    opacity: Math.round((Number.parseInt(hex.slice(7), 16) / 255) * 1000) / 1000,
  }
}
export const paintReaders: readonly Reader<IntentPaint>[] = [
  readColor,
  readFaded,
  object({ color: readColor }, readOpacity),
  object({ image: readImage }, { fit: literal(imageFits), ...readOpacity }),
  readGradient,
]
