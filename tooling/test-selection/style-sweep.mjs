export const allStylesVariable = "AIRDESIGN_STYLES"

const sweepsEveryStyle = [
  /^packages\/taste\/files\/procedures\/choose-style\/styles\//,
  /^packages\/taste\/src\/variables\//,
  /^packages\/taste\/files\/variables\//,
  /^packages\/doom\/src\/model\/(?:theme|variables|text-faces)\.ts$/,
  /^packages\/taste\/src\/(?:restyled-blocks|older-drawing)\.ts$/,
  /^packages\/taste\/src\/saved-decks\//,
  /^packages\/agent\/src\/operations\/variables\.ts$/,
]

export const styleSweepFile = (changed) =>
  changed === null
    ? "the change could not be read"
    : changed.find((file) => sweepsEveryStyle.some((pattern) => pattern.test(file)))

export const stylesFor = (changed, { full = false } = {}) => {
  const because = full ? "--full runs every style" : styleSweepFile(changed)
  return because === undefined ? { styles: "" } : { styles: "all", stylesBecause: because }
}

export const styleLine = (result) =>
  result.styles === "all"
    ? `every style: ${result.stylesBecause}`
    : "styles: House and Midnight; a style, theme or old-deck file runs them all"
