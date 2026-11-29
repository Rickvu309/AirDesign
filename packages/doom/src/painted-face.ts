export const weightNames = [
  "Thin",
  "ExtraLight",
  "Light",
  "Regular",
  "Medium",
  "SemiBold",
  "Bold",
  "ExtraBold",
  "Black",
] as const

export type WeightName = (typeof weightNames)[number]

export type PaintedFace = {
  readonly family: string
  readonly font: string
  readonly weight: number
  readonly name: WeightName
  readonly bold: boolean
}

const weightOf: Readonly<Record<WeightName, number>> = {
  Thin: 100,
  ExtraLight: 200,
  Light: 300,
  Regular: 400,
  Medium: 500,
  SemiBold: 600,
  Bold: 700,
  ExtraBold: 800,
  Black: 900,
}

export const paintsBold = (styleWeight: number): boolean => styleWeight >= weightOf.SemiBold

const wholeFamilies = new Set(["Archivo Black", "Love Light", "Shadows Into Light"])
const faceSuffix = / (thin|extra ?light|light|medium|semi ?bold|extra ?bold|black)$/i

function namedWeight(
  font: string,
): { readonly family: string; readonly name: WeightName; readonly weight: number } | undefined {
  if (wholeFamilies.has(font)) return undefined
  const found = faceSuffix.exec(font)
  if (found === null) return undefined
  const word = (found[1] ?? "").replace(" ", "").toLowerCase()
  const name = weightNames.find((each) => each.toLowerCase() === word)
  if (name === undefined) return undefined
  const family = font.slice(0, found.index)
  return family.length === 0 ? undefined : { family, name, weight: weightOf[name] }
}

export function familyOf(font: string): string {
  return namedWeight(font)?.family ?? font
}

export function paintedFace(font: string, styleWeight: number, bold: boolean | undefined): PaintedFace {
  const named = namedWeight(font)
  const family = named?.family ?? font
  if (bold !== true && named !== undefined) return { family, font, weight: named.weight, name: named.name, bold: false }
  const flagged = bold ?? paintsBold(styleWeight)
  return flagged
    ? { family, font: family, weight: weightOf.Bold, name: "Bold", bold: true }
    : { family, font: family, weight: weightOf.Regular, name: "Regular", bold: false }
}

export function storedFace(
  family: string,
  weight: WeightName | number,
): { readonly font: string; readonly bold: boolean } {
  const value = typeof weight === "number" ? weight : weightOf[weight]
  if (value === weightOf.Bold) return { font: family, bold: true }
  const name = typeof weight === "string" ? weight : weightNames.find((each) => weightOf[each] === value)
  if (name === undefined || value === weightOf.Regular) return { font: family, bold: false }
  return { font: `${family} ${name}`, bold: false }
}
