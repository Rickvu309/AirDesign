import { BlockPropertyError } from "./block-props.js"
import { blockOf } from "./blocks/index.js"
import { exhibitIn, exhibitProps, Unfit } from "./compose-exhibit.js"
import {
  type Built,
  type Composed,
  type Deck,
  type Grid,
  gridOf,
  type Layout,
  kickerAndTitle,
  type Place,
  type Refused,
  share,
  type SlideSpec,
  sourceLine,
  span,
  type TextMeasure,
  centred,
} from "./compose-grid.js"
import { cover, quote, section, statement } from "./compose-poster.js"
import { variablesOf } from "./variables.js"

export { exhibitProps } from "./compose-exhibit.js"
export {
  type Band,
  type Body,
  type Composed,
  type Exhibit,
  type Figure,
  type Layout,
  layouts,
  type Place,
  type Point,
  type Refused,
  type SlideSpec,
} from "./compose-grid.js"

function titled(grid: Grid, measure: TextMeasure, deck: Deck, spec: SlideSpec, w = grid.width): Built {
  return kickerAndTitle(grid, measure, deck, spec, { x: grid.left, w, y: grid.titleY }, "title", "background")
}

function bodyTop(grid: Grid, built: Built) {
  return Math.max(grid.bodyY, built.bottom + grid.gap.section)
}

function figures(grid: Grid, measure: TextMeasure, deck: Deck, spec: SlideSpec): Composed | Refused {
  const items = spec.figures ?? []
  if (items.length < 1 || items.length > 4)
    return { field: "figures", note: "The figures layout takes 1 to 4 figures, each { value, label }." }
  const head = titled(grid, measure, deck, spec)
  const top = bodyTop(grid, head)
  const display = grid.text("display").size
  const per = Math.floor(grid.columns / items.length)
  const places: Place[] = []
  let tallest = 0
  const cells = items.map((item, at) => {
    const cols = span(grid, at * per, Math.max(1, per - (items.length > 1 ? 1 : 0)))
    const w = items.length === 1 ? span(grid, 0, share(grid, 0.66)).w : cols.w
    const labelH = measure(item.label, "body", w)
    tallest = Math.max(tallest, labelH)
    return { item, x: cols.x, w }
  })
  const steps = [display * 3, display * 2, display * 1.5, grid.text("bigNumber").size, grid.text("title").size]
  const oneLine = (size: number) =>
    cells.every(({ item, w }) => measure(item.value, "bigNumber", w, size) <= Math.ceil(size * 1.3))
  const size = steps.slice(Math.max(0, items.length - 1)).find(oneLine) ?? steps.at(-1)!
  const valueH = Math.ceil(size * 1.05)
  const textW = span(grid, 0, share(grid, 0.66)).w
  const textH = spec.text === undefined ? 0 : measure(spec.text, "body2", textW)
  const used = 4 + grid.gap.group + valueH + grid.gap.related + tallest + (textH > 0 ? grid.gap.section + textH : 0)
  const y = centred(top, grid.bottom - top, used)
  for (const { item, x, w } of cells) {
    places.push({ kind: "rule", box: { x, y, w, h: 4 }, fill: "text" })
    places.push({
      kind: "text",
      box: { x, y: y + 4 + grid.gap.group, w, h: valueH },
      text: item.value,
      look: { textStyle: "bigNumber", size, color: "accent1" },
    })
    places.push({
      kind: "text",
      box: { x, y: y + 4 + grid.gap.group + valueH + grid.gap.related, w, h: measure(item.label, "body", w) },
      text: item.label,
      look: { textStyle: "body", color: "text" },
    })
  }
  if (spec.text !== undefined)
    places.push({
      kind: "text",
      box: { x: grid.left, y: y + used - textH, w: textW, h: textH },
      text: spec.text,
      look: { textStyle: "body2", color: "text2" },
    })
  return {
    layout: "figures",
    places: [...head.places, ...places, ...sourceLine(grid, measure, spec, grid.left, grid.width)],
  }
}

function exhibitSlide(grid: Grid, measure: TextMeasure, deck: Deck, spec: SlideSpec): Composed | Refused {
  if (spec.exhibit === undefined)
    return { field: "exhibit", note: "The exhibit layout needs an exhibit: { block, ...props }." }
  const head = titled(grid, measure, deck, spec)
  const top = bodyTop(grid, head)
  const room = { x: grid.left, y: top, w: grid.width, h: grid.bottom - top }
  return {
    layout: "exhibit",
    body: { y: room.y, h: room.h, members: [head.places.length] },
    places: [
      ...head.places,
      exhibitIn(deck, spec.exhibit, room),
      ...sourceLine(grid, measure, spec, grid.left, grid.width),
    ],
  }
}

function stackedSplit(grid: Grid, measure: TextMeasure, deck: Deck, spec: SlideSpec): Composed | Refused {
  const head = titled(grid, measure, deck, spec)
  const dekW = span(grid, 0, share(grid, 2 / 3)).w
  const dekH = measure(spec.text!, "body2", dekW)
  const dek: Place = {
    kind: "text",
    box: { x: grid.left, y: head.bottom + grid.gap.group, w: dekW, h: dekH },
    text: spec.text!,
    look: { textStyle: "body2", color: "text2" },
  }
  const top = Math.max(grid.bodyY, head.bottom + grid.gap.group + dekH + grid.gap.section)
  const room = { x: grid.left, y: top, w: grid.width, h: grid.bottom - top }
  const at = head.places.length + 1
  return {
    layout: "split",
    body: { y: room.y, h: room.h, members: [at] },
    places: [
      ...head.places,
      dek,
      exhibitIn(deck, spec.exhibit!, room),
      ...sourceLine(grid, measure, spec, grid.left, grid.width),
    ],
  }
}

function split(grid: Grid, measure: TextMeasure, deck: Deck, spec: SlideSpec): Composed | Refused {
  if (spec.exhibit === undefined || spec.text === undefined)
    return {
      field: spec.exhibit === undefined ? "exhibit" : "text",
      note: "The split layout needs an exhibit and text.",
    }
  const least = blockOf(spec.exhibit.block, variablesOf(deck.theme, deck.size), deck.theme)?.minimum.w ?? 0
  for (const main of [share(grid, 2 / 3), share(grid, 3 / 4)]) {
    if (span(grid, 0, main).w < least) continue
    try {
      return splitAt(grid, measure, deck, spec, main)
    } catch (error) {
      if (!(error instanceof Unfit || (error instanceof BlockPropertyError && error.field.startsWith("box"))))
        throw error
    }
  }
  return stackedSplit(grid, measure, deck, spec)
}

function splitAt(grid: Grid, measure: TextMeasure, deck: Deck, spec: SlideSpec, main: number): Composed {
  if (spec.exhibit === undefined || spec.text === undefined) throw new Error("split needs an exhibit and text")
  const head = titled(grid, measure, deck, spec)
  const top = bodyTop(grid, head)
  const left = span(grid, 0, main)
  const right = span(grid, main, grid.columns - main)
  const room = { x: left.x, y: top, w: left.w, h: grid.bottom - top }
  const notesX = right.x + grid.gap.group
  const notesW = right.w - grid.gap.group
  const notesH = measure(spec.text, "body2", notesW)
  const at = head.places.length
  return {
    layout: "split",
    body: { y: room.y, h: room.h, members: [at, at + 1, at + 2] },
    places: [
      ...head.places,
      exhibitIn(deck, spec.exhibit, room),
      {
        kind: "rule",
        box: { x: right.x, y: top, w: 2, h: Math.max(notesH, grid.text("body2").line * 3) },
        fill: "accent1",
      },
      { kind: "text", box: { x: notesX, y: top, w: notesW, h: notesH }, text: spec.text, look: { textStyle: "body2" } },
      ...sourceLine(grid, measure, spec, grid.left, grid.width),
    ],
  }
}

function rail(grid: Grid, measure: TextMeasure, deck: Deck, spec: SlideSpec): Composed | Refused {
  if (spec.exhibit === undefined)
    return { field: "exhibit", note: "The rail layout needs an exhibit: { block, ...props }." }
  const side = share(grid, 1 / 3)
  const left = span(grid, 0, side)
  const right = span(grid, side, grid.columns - side)
  const head = kickerAndTitle(
    grid,
    measure,
    deck,
    spec,
    { x: left.x, w: left.w, y: grid.titleY },
    "title",
    "background",
  )
  const places: Place[] = [...head.places]
  if (spec.text !== undefined) {
    const h = measure(spec.text, "body2", left.w)
    places.push({
      kind: "text",
      box: { x: left.x, y: head.bottom + grid.gap.section, w: left.w, h },
      text: spec.text,
      look: { textStyle: "body2", color: "text2" },
    })
  }
  const x = right.x + grid.gap.group
  const room = { x, y: grid.titleY, w: right.w - grid.gap.group, h: grid.bottom - grid.titleY }
  return {
    layout: "rail",
    body: { y: room.y, h: room.h, members: [places.length + 1] },
    places: [
      ...places,
      {
        kind: "rule",
        box: { x: right.x - grid.gutter / 2, y: grid.titleY, w: 2, h: grid.bottom - grid.titleY },
        fill: "background2-10",
      },
      exhibitIn(deck, spec.exhibit, room),
      ...sourceLine(grid, measure, spec, x, room.w),
    ],
  }
}

function columns(grid: Grid, measure: TextMeasure, deck: Deck, spec: SlideSpec): Composed | Refused {
  const items = spec.points ?? []
  if (items.length < 2 || items.length > 4)
    return { field: "points", note: "The columns layout takes 2 to 4 points, each { heading, text }." }
  const head = titled(grid, measure, deck, spec)
  const top = bodyTop(grid, head)
  const per = Math.floor(grid.columns / items.length)
  const numeral = grid.text("heading")
  const cells = items.map((item, at) => {
    const cols = span(grid, at * per, per)
    const w = cols.w - (at < items.length - 1 ? grid.gap.group : 0)
    const headH = measure(item.heading, "title", w)
    const textH = item.text === undefined ? 0 : measure(item.text, "body", w)
    return { item, x: cols.x, w, headH, textH }
  })
  const tallestHead = Math.max(...cells.map((cell) => cell.headH))
  const tallestText = Math.max(...cells.map((cell) => cell.textH))
  const noteW = span(grid, 0, share(grid, 0.66)).w
  const noteH = spec.text === undefined ? 0 : measure(spec.text, "body2", noteW)
  const columnsH = numeral.line + grid.gap.related + 4 + grid.gap.group + tallestHead + grid.gap.group + tallestText
  const used = columnsH + (noteH > 0 ? grid.gap.section + noteH : 0)
  const y = centred(top, grid.bottom - top, used)
  const places: Place[] = []
  if (spec.text !== undefined)
    places.push({
      kind: "text",
      box: { x: grid.left, y: y + columnsH + grid.gap.section, w: noteW, h: noteH },
      text: spec.text,
      look: { textStyle: "body2", color: "text2" },
    })
  cells.forEach(({ item, x, w, headH, textH }, at) => {
    places.push({
      kind: "text",
      box: { x, y, w, h: numeral.line },
      text: String(at + 1).padStart(2, "0"),
      look: { textStyle: "heading", color: "accent1" },
    })
    const ruleY = y + numeral.line + grid.gap.related
    places.push({ kind: "rule", box: { x, y: ruleY, w, h: 4 }, fill: "text" })
    const headY = ruleY + 4 + grid.gap.group
    places.push({ kind: "text", box: { x, y: headY, w, h: headH }, text: item.heading, look: { textStyle: "title" } })
    if (item.text !== undefined)
      places.push({
        kind: "text",
        box: { x, y: headY + tallestHead + grid.gap.group, w, h: textH },
        text: item.text,
        look: { textStyle: "body", color: "text2" },
      })
  })
  return {
    layout: "columns",
    places: [...head.places, ...places, ...sourceLine(grid, measure, spec, grid.left, grid.width)],
  }
}

export type Pace = { readonly index: number; readonly sections: number; readonly previous?: Layout }

export function chooseLayout(spec: SlideSpec, pace: Pace): Layout {
  if (spec.layout !== undefined) return spec.layout
  if (spec.figures !== undefined) return "figures"
  if (spec.points !== undefined) return "columns"
  const short = spec.title.split(/\s+/).length <= 9
  if (spec.exhibit !== undefined && spec.text !== undefined)
    return pace.previous === "split" && short ? "rail" : "split"
  if (spec.exhibit !== undefined) return pace.previous === "exhibit" && short ? "rail" : "exhibit"
  return pace.index === 0 ? "cover" : "statement"
}

const emptyBandShare = 0.25

export function composition(given: SlideSpec, deck: Deck, measure: TextMeasure, pace: Pace): Composed | Refused {
  const spec = given.exhibit === undefined ? given : { ...given, exhibit: exhibitProps(given.exhibit, given.title) }
  const grid = gridOf(deck)
  const chosen = chooseLayout(spec, pace)
  const attempt = (layout: Layout) => {
    try {
      return laidOut(layout, grid, measure, deck, spec, pace)
    } catch (error) {
      if (error instanceof Unfit) return { field: "exhibit", note: error.message }
      if (layout === "rail" && error instanceof BlockPropertyError && error.field.startsWith("box"))
        return { field: "exhibit", note: error.message }
      throw error
    }
  }
  const first = attempt(chosen)
  const layout = "note" in first && chosen === "rail" ? (spec.text === undefined ? "exhibit" : "split") : chosen
  const made = layout === chosen ? first : attempt(layout)
  if ("note" in made) return made
  const most = emptyBandShare
  const band = { top: grid.titleY, bottom: grid.sourceY + grid.text("caption").line, most: most * grid.slide.h }
  const sure = checked(made, grid, layout)
  return "note" in sure ? sure : { ...sure, band }
}

function laidOut(layout: Layout, grid: Grid, measure: TextMeasure, deck: Deck, spec: SlideSpec, pace: Pace) {
  return (() => {
    switch (layout) {
      case "cover":
        return cover(grid, measure, deck, spec)
      case "section":
        return section(grid, measure, deck, spec, pace.sections + 1)
      case "statement":
        return statement(grid, measure, deck, spec)
      case "figures":
        return figures(grid, measure, deck, spec)
      case "exhibit":
        return exhibitSlide(grid, measure, deck, spec)
      case "split":
        return split(grid, measure, deck, spec)
      case "rail":
        return rail(grid, measure, deck, spec)
      case "columns":
        return columns(grid, measure, deck, spec)
      case "quote":
        return quote(grid, measure, spec)
    }
  })()
}

function checked(made: Composed, grid: Grid, layout: Layout): Composed | Refused {
  const end = Math.max(
    ...made.places
      .filter((place) =>
        place.kind === "text" ? place.look.textStyle !== "caption" : place.kind === "block" || place.bleed !== true,
      )
      .map((place) => place.box.y + place.box.h),
  )
  if (end > grid.bottom + 1)
    return {
      field: "title",
      note: `This ${layout} slide runs ${String(Math.ceil(end - grid.bottom))} px past the body. Shorten the title or text, or move points to another slide.`,
    }
  return made
}
