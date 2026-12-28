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

function collectHexes(paints: readonly doom.Paint[] | undefined, found: Set<string>): void {
  if (paints === undefined) return
  for (const paint of paints) {
    if (paint.kind === "solid") {
      if (typeof paint.color === "string") found.add(paint.color.slice(1).toUpperCase())
    } else if (paint.kind === "gradient") {
      for (const stop of paint.stops) {
        if (typeof stop.color === "string") found.add(stop.color.slice(1).toUpperCase())
      }
    }
  }
}

function deckColors(view: doom.Doom): readonly string[] {
  const found = new Set<string>()
  for (const node of view.nodes.values()) {
    collectHexes(propOf(node, "fills"), found)
    collectHexes(propOf(node, "strokes"), found)
    const spans = propOf(node, "text")?.spans
    if (spans !== undefined) {
      for (const span of spans) {
        if (typeof span.color === "string") found.add(span.color.slice(1).toUpperCase())
      }
    }
  }
  return [...found]
}

export function lazyPalette(theme: doom.Theme, readView: () => doom.Doom): Palette {
  const colors = templateColors(theme)
  let cachedView: doom.Doom | undefined
  let cachedDeck: readonly string[] | undefined
  return {
    templateColors: colors,
    get deck(): readonly string[] {
      const latest = readView()
      if (latest !== cachedView || cachedDeck === undefined) {
        cachedView = latest
        cachedDeck = deckColors(latest)
      }
      return cachedDeck
    },
  }
}

export function paletteOf(view: doom.Doom, theme: doom.Theme): Palette {
  return lazyPalette(theme, () => view)
}
