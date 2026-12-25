import * as doom from "@airdesign/doom"

const effectsDrawn: ReadonlySet<string> = new Set(["dropShadow", "innerShadow", "layerBlur"])
const paintsDrawn: ReadonlySet<string> = new Set(["solid", "gradient"])

export function serverDraws(fold: doom.Doom, slide: doom.NodeId): boolean {
  const { effectStyles } = doom.deckOf(fold).theme
  return [slide, ...doom.descendantsOf(fold, slide).map(({ id }) => id)].every((id) => {
    const node = fold.nodes.get(id)
    const paints = [...(doom.propOf(node, "fills") ?? []), ...(doom.propOf(node, "strokes") ?? [])]
    const own = doom.propOf(node, "effects") ?? []
    const effects = typeof own === "string" ? effectStyles[own] : own
    return paints.every(({ kind }) => paintsDrawn.has(kind)) && effects.every(({ kind }) => effectsDrawn.has(kind))
  })
}
