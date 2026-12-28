import { forEachProduct } from "./product-words.ts"

export const colorCopy = {
  template: "Template colors",
  add: "Add color",
  moreOthers: "Show more colors",
  fewerOthers: "Show fewer colors",
  tints: "Tints",
  moreTints: "Show more tints",
  fewerTints: "Show fewer tints",
  back: "Back",
  opacityPercent: "Opacity percent",
  area: "Saturation and brightness",
  hue: "Hue",
  hex: "Hex",
  pick: "Pick a color from the screen",
  lighter: (name: string, percent: number) => `${name}, lighter ${String(percent)}%`,
  darker: (name: string, percent: number) => `${name}, darker ${String(percent)}%`,
  hexName: (hex: string) => `#${hex}`,
  areaValue: (saturation: number, brightness: number) =>
    `Saturation ${String(saturation)}%, brightness ${String(brightness)}%`,
} as const

export const colorFileCopy = forEachProduct(({ file }) => ({
  others: `Others in this ${file}`,
  own: `Colors in this ${file}`,
  apply: `Apply to ${file}`,
  applyLabel: (hex: string) => `Make ${hex.toUpperCase()} the ${file}'s main color`,
}))
