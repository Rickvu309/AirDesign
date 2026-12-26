import { Color } from "three"
import type { Shot } from "../film.js"
import { clamp } from "../pose/numbers.js"

export type Props = NonNullable<Shot["set"]>["props"]

const written = /#(?:[0-9a-f]{6}|[0-9a-f]{3})\b|rgb\([^)]*\)|[a-z]+/g

function colorOf(text: string): string[] {
  if (text.startsWith("rgb(")) {
    const parts = text.match(/\d+(?:\.\d+)?%?/g) ?? []
    return parts.length === 3 ? [`rgb(${parts.join(", ")})`] : []
  }
  return text.startsWith("#") || Object.hasOwn(Color.NAMES, text) ? [text] : []
}

export const colorsIn = (value: unknown): string[] =>
  typeof value === "string" ? (value.toLowerCase().match(written) ?? []).flatMap(colorOf) : []

export const numberIn = (props: Props, name: string, least: number, most: number): number | null => {
  const value = props[name]
  return typeof value === "number" && Number.isFinite(value) ? clamp(value, least, most) : null
}

export function spotIn(props: Props, name: string): readonly [number, number] | null {
  const value = props[name]
  const [across, down] =
    typeof value === "string"
      ? value
          .trim()
          .split(/[\s,]+/)
          .map(Number)
      : []
  return across === undefined || down === undefined || !Number.isFinite(across + down)
    ? null
    : [clamp(across), clamp(down)]
}
