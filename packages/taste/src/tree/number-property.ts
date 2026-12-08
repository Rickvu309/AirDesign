import type { Property } from "./block-props.js"

export function number(
  fallback: number,
  meaning: string,
  fits: (value: number) => boolean = () => true,
): Property<number> {
  return {
    type: meaning,
    default: fallback,
    accepts: (value): value is number => typeof value === "number" && Number.isFinite(value) && fits(value),
  }
}
