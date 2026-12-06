import * as doom from "@airdesign/doom"
import {
  type Band,
  BlockPropertyError,
  type Body,
  composition,
  layouts,
  type Layout,
  type Place,
  type SlideSpec,
} from "@airdesign/taste"

import { refused } from "./answer.js"
import type { DeckHost } from "./deck-host.js"

async function themeMeasure(host: Pick<DeckHost, "measure">, view: doom.Doom, texts: readonly string[]) {
  if (host.measure === undefined) return undefined
  try {
    const read = await host.measure([view], undefined, texts, [])
    return typeof read === "string" ? undefined : read.measure
  } catch {
    return undefined
  }
}

export const composeFields = [
  "slide",
  "after",
  "layout",
  "kicker",
  "title",
  "text",
  "exhibit",
  "figures",
  "points",
  "source",
  "notes",
] as const

export type ComposeSteps = {
  readonly insert: (fields: Readonly<Record<string, unknown>>) => Promise<unknown>
  readonly remove: (targets: readonly string[]) => Promise<void>
  readonly update: (fields: Readonly<Record<string, unknown>>) => Promise<void>
  readonly stop: (answer: ReturnType<typeof refused>) => never
  readonly boxes: (
    slide: string,
  ) => Promise<ReadonlyMap<string, { readonly y: number; readonly h: number }> | undefined>
  readonly sparse: (slide: string, title: string, note: string) => void
}

export type ComposeMemory = { layouts: Layout[]; sections: number }

const words = (raw: unknown) => typeof raw === "string" && raw.trim() !== ""

function readSpec(fields: Readonly<Record<string, unknown>>): SlideSpec | ReturnType<typeof refused> {
  const bad = (field: string, note: string) => refused("field", { field, note })
  if (!words(fields.title)) return bad("title", "Give the slide a title: one sentence that states its claim.")
  if (fields.layout !== undefined && !layouts.includes(fields.layout as Layout))
    return bad("layout", `Use one of ${layouts.join(", ")}, or leave layout out to let the deck choose.`)
  for (const field of ["kicker", "text", "source"] as const)
    if (fields[field] !== undefined && !words(fields[field]))
      return bad(field, `Give ${field} as words, or leave it out.`)
  const exhibit = fields.exhibit
  if (
    exhibit !== undefined &&
    (typeof exhibit !== "object" || exhibit === null || !words((exhibit as { block?: unknown }).block))
  )
    return bad("exhibit", 'Give the exhibit as { block: "<kit block>", ...its props }.')
  const listOf = (field: "figures" | "points", keys: readonly string[]) => {
    const list = fields[field]
    if (list === undefined) return undefined
    if (
      !Array.isArray(list) ||
      list.some(
        (item) =>
          typeof item !== "object" ||
          item === null ||
          keys.some((key) => !words((item as Record<string, unknown>)[key])),
      )
    )
      return bad(field, `Give ${field} as a list of { ${keys.join(", ")} }.`)
    return undefined
  }
  return listOf("figures", ["value", "label"]) ?? listOf("points", ["heading"]) ?? (fields as SlideSpec)
}

function textsOf(spec: SlideSpec): string[] {
  return [
    spec.title,
    spec.kicker,
    spec.text,
    spec.source,
    "0123456789“",
    ...(spec.figures ?? []).flatMap((each) => [each.value, each.label]),
    ...(spec.points ?? []).flatMap((each) => [each.heading, each.text]),
  ].filter((each): each is string => typeof each === "string")
}

function lookOf(place: Place): Readonly<Record<string, unknown>> {
  if (place.kind === "rule") return { kind: "shape", shape: "rect", fill: place.fill, stroke: "none", box: place.box }
  if (place.kind === "block") {
    const { block, ...props } = place.exhibit
    return { kind: "block", block, ...props, box: place.box }
  }
  const { textStyle, color, size, align, letterSpacing } = place.look
  return {
    kind: "text",
    text: place.text,
    textStyle,
    wrap: "whole",
    box: place.box,
    ...(color === undefined ? {} : { color }),
    ...(size === undefined ? {} : { size }),
    ...(align === undefined ? {} : { align }),
    ...(place.look.case === undefined ? {} : { case: place.look.case }),
    ...(letterSpacing === undefined ? {} : { letterSpacing }),
  }
}

async function centreBody(
  body: Body,
  places: readonly Place[],
  ids: readonly string[],
  slide: string,
  steps: ComposeSteps,
) {
  const boxes = await steps.boxes(slide)
  const spans = body.members.map((at) => {
    const real = boxes?.get(ids[at]!)
    return { at, y: places[at]!.box.y, h: real?.h ?? places[at]!.box.h }
  })
  const top = Math.min(...spans.map((each) => each.y))
  const used = Math.max(...spans.map((each) => each.y + each.h)) - top
  const shift = Math.max(0, Math.round((body.h - used) * 0.46)) + body.y - top
  if (shift < 4) return
  for (const { at } of spans) await steps.update({ target: ids[at]!, box: { y: places[at]!.box.y + shift } })
}

async function checkBand(
  band: Band,
  places: readonly Place[],
  ids: readonly string[],
  slide: string,
  title: string,
  steps: ComposeSteps,
) {
  const boxes = await steps.boxes(slide)
  const spans = places
    .map((place, at) => ({ place, real: boxes?.get(ids[at]!) }))
    .map(({ place, real }) => [real?.y ?? place.box.y, (real?.y ?? place.box.y) + (real?.h ?? place.box.h)] as const)
    .map(([from, to]) => [Math.max(band.top, from), Math.min(band.bottom, to)] as const)
    .filter(([from, to]) => to > from)
    .sort((a, b) => a[0] - b[0])
  let reached = band.top
  let widest = 0
  for (const [from, to] of [...spans, [band.bottom, band.bottom] as const]) {
    widest = Math.max(widest, from - reached)
    reached = Math.max(reached, to)
  }
  if (widest > band.most)
    steps.sparse(
      slide,
      title,
      `${String(Math.round(widest))} px of this slide is one empty band. Add the so-what as text, give the exhibit more to show, or merge the slide with a neighbour.`,
    )
}

export async function composeSlide(
  view: doom.Doom,
  host: Pick<DeckHost, "measure">,
  fields: Readonly<Record<string, unknown>>,
  memory: ComposeMemory,
  steps: ComposeSteps,
): Promise<string> {
  const spec = readSpec(fields)
  if ("fields" in spec) return steps.stop(spec)
  const deck = doom.deckOf(view)
  const read = await themeMeasure(host, view, textsOf(spec))
  const measure = read ?? doom.measureWith({})
  const height = (text: string, style: doom.TextStyleName, width: number, size?: number) => {
    const marked = doom.textFromMarkdown(text, style)
    const plain = { ...marked, paras: marked.paras.map((para) => ({ ...para, wrap: "whole" as const })) }
    const sized =
      size === undefined
        ? plain
        : {
            ...plain,
            spans:
              plain.spans.length === 0
                ? [{ end: plain.chars.length, size }]
                : plain.spans.map((span) => ({ ...span, size })),
          }
    return Math.ceil(measure(sized, deck.theme, width).h)
  }
  const slides = doom.slidesOf(view).map((slide) => slide.id as string)
  const into = typeof fields.slide === "string" ? fields.slide : undefined
  if (into !== undefined && !slides.includes(into))
    return steps.stop(
      refused("field", {
        field: "slide",
        note: `No slide ${into} in this deck. Give a slide id, or leave slide out to add one.`,
      }),
    )
  const after = typeof fields.after === "string" ? fields.after : undefined
  const index =
    into !== undefined ? slides.indexOf(into) : after !== undefined ? slides.indexOf(after) + 1 : slides.length
  const pace = {
    index,
    sections: memory.sections,
    ...(memory.layouts.length === 0 ? {} : { previous: memory.layouts.at(-1)! }),
  }
  const made = (() => {
    try {
      return composition(spec, deck, height, pace)
    } catch (error) {
      if (error instanceof BlockPropertyError) return { field: `exhibit.${error.field}`, note: error.message }
      if (error instanceof doom.TreeRefused) return { field: "exhibit", note: "These exhibit values cannot be drawn." }
      throw error
    }
  })()
  if ("note" in made) return steps.stop(refused("field", made))
  const notes = typeof fields.notes === "string" ? { notes: fields.notes } : {}
  const fill = { fill: made.fill ?? "background" }
  let slide: string
  if (into !== undefined) {
    const old = doom.childrenOf(view, into as doom.NodeId).map((child) => child.id as string)
    if (old.length > 0) await steps.remove(old)
    await steps.update({ target: into, ...fill, ...notes })
    slide = into
  } else {
    slide = String(await steps.insert({ kind: "slide", ...(after === undefined ? {} : { after }), ...fill, ...notes }))
  }
  try {
    const ids: string[] = []
    for (const place of made.places) ids.push(String(await steps.insert({ parent: slide, ...lookOf(place) })))
    if (made.body !== undefined) await centreBody(made.body, made.places, ids, slide, steps)
    if (made.band !== undefined && made.fill === undefined)
      await checkBand(made.band, made.places, ids, slide, spec.title, steps)
  } catch (error) {
    if (into === undefined) await steps.remove([slide])
    throw error
  }
  memory.layouts.push(made.layout)
  if (made.layout === "section") memory.sections += 1
  return slide
}
