import { accentContrast, channels, contrastRatio, tinted, type Hex } from "@airdesign/doom"

export const contrastOf = (one: Hex, other: Hex) => contrastRatio(channels(one), channels(other))

export const rgbOf = (hex: Hex) => channels(hex).map(String).join(" ")

export const isPale = (hex: Hex) => contrastOf(hex, tinted(hex, 1)) < accentContrast.fill

export function inkOn(hex: Hex): Hex {
  const white = tinted(hex, 1)
  const black = tinted(hex, -1)
  return contrastOf(hex, white) >= contrastOf(hex, black) ? white : black
}
