import type { Color } from "@airdesign/doom"

const tintWords = (tint: number) => `${tint > 0 ? "+" : "-"}${String(Math.round(Math.abs(tint) * 100))}`
export const colorWords = (color: Color): string =>
  typeof color === "string"
    ? color
    : color.tint === undefined || color.tint === 0
      ? color.var
      : `${color.var}${tintWords(color.tint)}`
