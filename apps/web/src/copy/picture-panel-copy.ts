export const picturePanelCopy = {
  mode: "Fill mode",
  color: "Color",
  recolor: "Recolor",
  removeRecolor: "Remove recolor",
  brandColor: "Brand color",
  applyToDeck: "Apply to deck",
  applyBrandColor: (hex: string) => `Make ${hex.toUpperCase()} the deck's main color`,
} as const

export const pictureWords = {
  original: "Original",
  fill: "Fill",
  fit: "Fit",
  crop: "Crop",
  tile: "Tile",
  stretch: "Stretch",
  grayscale: "Grayscale",
  duotone: "Duotone",
  dark: "Dark",
  light: "Light",
} as const satisfies Readonly<Record<string, string>>
