import {
  type IntentColor,
  type IntentGradient,
  type Reader,
  boolean,
  finite,
  gradientRange,
  list,
  object,
  pair,
  readAngle,
  refined,
} from "../model/index.js"

const most = 16

const pairSchema = ([min, max]: readonly [number, number]) => ({
  type: "array",
  items: { type: "number", minimum: min, maximum: max },
  minItems: 2,
  maxItems: 2,
})

export const gradientSchema = (color: object, fraction: object) => ({
  type: "object",
  additionalProperties: false,
  required: ["gradient"],
  properties: {
    gradient: { type: "array", items: color, minItems: 2, maxItems: most },
    stops: { type: "array", items: fraction, minItems: 2, maxItems: most },
    angle: { type: "number" },
    radial: { type: "boolean" },
    opacities: { type: "array", items: fraction, minItems: 2, maxItems: most },
    center: pairSchema(gradientRange.center),
    radius: pairSchema(gradientRange.radius),
    opacity: fraction,
  },
})

const readFractions = list(finite(0, 1), most, 2)

export function gradientReader(readColor: Reader<IntentColor>): Reader<IntentGradient> {
  const placed: Reader<IntentGradient> = refined(
    object(
      { gradient: list(readColor, most, 2) },
      {
        stops: readFractions,
        angle: readAngle,
        radial: boolean,
        opacities: readFractions,
        center: pair(finite(...gradientRange.center)),
        radius: pair(finite(...gradientRange.radius)),
        opacity: finite(0, 1),
      },
    ),
    ({ gradient, stops }) =>
      stops === undefined ||
      (stops.length === gradient.length && stops.every((at, index) => index === 0 || at >= stops[index - 1]!)),
    "stops",
    { code: "gradient-stops" },
  )
  return refined(
    placed,
    ({ gradient, opacities }) => opacities === undefined || opacities.length === gradient.length,
    "opacities",
    { code: "gradient-opacities" },
  )
}
