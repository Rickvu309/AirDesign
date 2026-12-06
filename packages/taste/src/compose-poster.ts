import {
  type Composed,
  type Deck,
  type Grid,
  kickerAndTitle,
  type Place,
  posterSize,
  readable,
  share,
  shifted,
  type SlideSpec,
  sourceLine,
  span,
  stacked,
  type TextMeasure,
  balanced,
  centred,
} from "./compose-grid.js"

export function posterBlock(
  grid: Grid,
  measure: TextMeasure,
  deck: Deck,
  spec: SlideSpec,
  cols: { readonly x: number; readonly w: number },
  back: string,
  ink: string | undefined,
  dek: string,
): Place[] {
  const room = Math.round((grid.bottom - grid.titleY) * 0.72)
  const dekH =
    spec.text === undefined
      ? 0
      : grid.gap.section + measure(spec.text, "body", Math.min(cols.w, span(grid, 0, share(grid, 0.6)).w))
  const display = grid.text("display").size
  const tried = posterSize(grid, measure, spec.title, cols.w, room)
  const sizes = [tried, display * 1.5, undefined].filter(
    (each, at, all) => all.indexOf(each) === at && (each === undefined || tried === undefined || each <= tried),
  )
  const fits = (size: number | undefined) =>
    measure(spec.title, "display", cols.w, size) + dekH + grid.gap.section * 2 + 80 <= grid.bottom - grid.titleY
  const size = sizes.find(fits) ?? undefined
  const built = kickerAndTitle(grid, measure, deck, spec, { ...cols, y: 0 }, "display", back, ink, size)
  const places: Place[] = [
    {
      kind: "rule",
      box: { x: cols.x, y: -grid.gap.section - 8, w: span(grid, 0, 1).w, h: 8 },
      fill: readable(deck.theme, "accent1", ink ?? "text", back, 3),
    },
    ...built.places,
  ]
  if (spec.text !== undefined) {
    const w = Math.min(cols.w, span(grid, 0, share(grid, 0.6)).w)
    places.push({
      kind: "text",
      box: { x: cols.x, y: built.bottom + grid.gap.section, w, h: measure(spec.text, "body", w) },
      text: spec.text,
      look: { textStyle: "body", color: dek },
    })
  }
  return places
}

export function placedIn(grid: Grid, places: readonly Place[]): Place[] {
  const used = stacked(places)
  const first = Math.min(...places.map((place) => place.box.y))
  return shifted(places, grid.titleY + Math.max(0, Math.round((grid.bottom - grid.titleY - used) / 2)) - first)
}

export function cover(grid: Grid, measure: TextMeasure, deck: Deck, spec: SlideSpec): Composed {
  const panelFrom = grid.columns - share(grid, 1 / 3)
  const cols = span(grid, 0, panelFrom - 1)
  const panelX = span(grid, panelFrom, 1).x
  const panel: Place = {
    kind: "rule",
    box: { x: panelX, y: 0, w: grid.slide.w - panelX, h: grid.slide.h },
    fill: "accent1",
    bleed: true,
  }
  return {
    layout: "cover",
    places: [panel, ...placedIn(grid, posterBlock(grid, measure, deck, spec, cols, "background", undefined, "text2"))],
  }
}

export function section(grid: Grid, measure: TextMeasure, deck: Deck, spec: SlideSpec, index: number): Composed {
  const fill = "text"
  const ink = "background"
  const cols = span(grid, 0, share(grid, 0.75))
  const big = grid.text("display").size * 2
  const numeralH = Math.ceil(big * 1.05)
  const block = posterBlock(
    grid,
    measure,
    deck,
    { ...spec, kicker: spec.kicker ?? `Part ${String(index)}` },
    cols,
    fill,
    ink,
    ink,
  )
  const numeral: Place = {
    kind: "text",
    box: { x: cols.x, y: -grid.gap.section * 2 - 8 - numeralH, w: cols.w, h: numeralH },
    text: String(index).padStart(2, "0"),
    look: { textStyle: "bigNumber", size: big, color: readable(deck.theme, "accent1", ink, fill, 3) },
  }
  return { layout: "section", fill, places: placedIn(grid, [numeral, ...block]) }
}

export function statement(grid: Grid, measure: TextMeasure, deck: Deck, spec: SlideSpec): Composed {
  const cols = span(grid, 0, share(grid, 0.8))
  const block = posterBlock(grid, measure, deck, spec, cols, "background", undefined, "text2")
  return {
    layout: "statement",
    places: [...placedIn(grid, block), ...sourceLine(grid, measure, spec, grid.left, grid.width)],
  }
}

export function quote(grid: Grid, measure: TextMeasure, spec: SlideSpec): Composed {
  const cols = span(grid, 1, share(grid, 0.75))
  const markSize = grid.text("display").size * 3
  const quoteSize = posterSize(grid, measure, spec.title, cols.w, Math.round((grid.bottom - grid.titleY) * 0.5))
  const fit = balanced(measure, spec.title, "display", cols.w, quoteSize)
  const textH = spec.text === undefined ? 0 : grid.text("label").line
  const markH = Math.ceil(markSize * 0.62) + grid.gap.section
  const used = markH + fit.h + (textH > 0 ? grid.gap.section + textH : 0)
  const y = centred(grid.titleY, grid.bottom - grid.titleY, used)
  const places: Place[] = [
    {
      kind: "text",
      box: {
        x: cols.x - Math.round(markSize * 0.05),
        y: y - Math.round(markSize * 0.3),
        w: markSize,
        h: Math.ceil(markSize * 1.0),
      },
      text: "“",
      look: { textStyle: "display", size: markSize, color: "accent1" },
    },
    {
      kind: "text",
      box: { x: cols.x, y: y + markH, w: fit.w, h: fit.h },
      text: spec.title,
      look: { textStyle: "display", ...(quoteSize === undefined ? {} : { size: quoteSize }) },
      title: true,
    },
  ]
  if (spec.text !== undefined)
    places.push({
      kind: "text",
      box: { x: cols.x, y: y + markH + fit.h + grid.gap.section, w: cols.w, h: textH },
      text: spec.text,
      look: { textStyle: "label", color: "text2", case: "upper", letterSpacing: 2 },
    })
  return { layout: "quote", places: [...places, ...sourceLine(grid, measure, spec, grid.left, grid.width)] }
}
