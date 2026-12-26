import type { LayoutFace } from "./layout-contract.js"
import { regularWeight, type ServedFace } from "./named-face.js"

const exactMark = "airdesign-face-"
export const exactFamily = (url: string): string => `${exactMark}${encodeURIComponent(url)}`
export const exactUrl = (family: string): string | undefined =>
  family.startsWith(exactMark) ? decodeURIComponent(family.slice(exactMark.length)) : undefined

type ExactFace = {
  readonly family: string
  readonly weight: number
  readonly style: "normal" | "italic"
  readonly variations: string
}

export function exactFace(file: ServedFace & { readonly url: string }, weight: number, face: LayoutFace): ExactFace {
  return {
    family: exactFamily(file.url),
    weight,
    style: file.style === "italic" ? "italic" : "normal",
    variations: Object.entries(face.axes)
      .map(([axis, value]) => `"${axis}" ${String(value)}`)
      .join(", "),
  }
}

export function weightRange(face: ServedFace): readonly [number, number] {
  const [low = regularWeight, high = low] = face.weight.split(" ").map(Number)
  return [low, high]
}

export function pickServedFace<T extends ServedFace>(
  faces: readonly T[],
  weight: number,
  italic: boolean,
): T | undefined {
  const styled = faces.filter((face) => face.style === (italic ? "italic" : "normal"))
  const pool = styled.length > 0 ? styled : faces
  const distance = (face: ServedFace) => {
    const [low, high] = weightRange(face)
    return weight < low ? low - weight : weight > high ? weight - high : 0
  }
  return [...pool].sort((one, two) => distance(one) - distance(two))[0]
}
