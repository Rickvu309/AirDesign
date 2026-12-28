import * as doom from "@airdesign/doom"
import { type Palette, type Swatch } from "@/design/color-choices"
import { namedByColor } from "@/design/color-names"
import { propOf } from "@airdesign/doom"
import { colorNameCopy } from "@/copy/color-name-copy"

function templateColors(theme: doom.Theme): readonly Swatch[] {
  const swatch = (role: doom.ColorVar) => ({ var: role, css: theme.colors[role].toUpperCase() })
  const palette = namedByColor(doom.paletteColorVars.map(swatch))
  const names = new Set(palette.map(({ name }) => name))
  const byColor = new Map(palette.map(({ css, name }) => [css, name]))
  const accent = palette.find(({ var: role }) => role === "accent1")
  if (accent !== undefined) byColor.set(accent.css, accent.name)
  const signs = namedByColor((["positive", "negative", "total"] as const).map(swatch)).map((entry) => {
    const shared = byColor.get(entry.css)
    if (shared !== undefined) return { ...entry, name: shared }
    let name = entry.name
    let number = 2
    while (names.has(name)) name = colorNameCopy.numbered(entry.name, number++)
    names.add(name)
    byColor.set(entry.css, name)
    return { ...entry, name }
  })
  return [...palette, ...signs]
}

type HexOf = (color: doom.Color) => string | null

const writtenOnly: HexOf = (color) => (typeof color === "string" ? color : null)

function* colorsOf(paints: readonly doom.Paint[] = []): Generator<doom.Color> {
  for (const paint of paints) {
    if (paint.kind === "solid") yield paint.color
    else if (paint.kind === "gradient") for (const { color } of paint.stops) yield color
  }
}

function movedColors(node: doom.Node): readonly doom.Color[] {
  const poses = (propOf(node, "motion")?.moves ?? []).flatMap(({ from, to, steps = [] }) => [from, to, ...steps])
  const ground = propOf(node, "timing")?.ground
  return [
    ...poses.flatMap((pose) => [pose?.fill, pose?.ink, pose?.stroke, pose?.markFill]),
    ...[ground, ...(ground?.turns ?? [])].flatMap((look) => look?.colors),
  ].filter((color) => color !== undefined)
}

function deckColors(view: doom.Doom, hexOf: HexOf): readonly string[] {
  const found = new Set<string>()
  for (const node of view.nodes.values()) {
    const { chars = "", spans = [] } = propOf(node, "text") ?? {}
    const inks = spans.length === 0 && chars !== "" ? [undefined] : spans.map((span) => span.color)
    for (const color of [
      ...colorsOf(propOf(node, "fills")),
      ...colorsOf(propOf(node, "strokes")),
      ...inks.map((ink) => ink ?? ({ var: "text" } as const)),
      ...movedColors(node),
    ]) {
      const hex = hexOf(color)
      if (hex !== null) found.add(hex.slice(1).toUpperCase())
    }
  }
  return [...found]
}

export function lazyPalette(theme: doom.Theme, readView: () => doom.Doom, product: doom.Product = "deck"): Palette {
  const hexOf: HexOf = product === "motion" ? (color) => doom.resolveColor(color, theme) : writtenOnly
  const colors = templateColors(theme)
  let cachedView: doom.Doom | undefined
  let cachedDeck: readonly string[] | undefined
  return {
    templateColors: colors,
    get deck(): readonly string[] {
      const latest = readView()
      if (latest !== cachedView || cachedDeck === undefined) {
        cachedView = latest
        cachedDeck = deckColors(latest, hexOf)
      }
      return cachedDeck
    },
  }
}

export function paletteOf(view: doom.Doom, theme: doom.Theme): Palette {
  return lazyPalette(theme, () => view)
}
