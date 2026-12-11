import * as doom from "@airdesign/doom"
import {
  accentBars,
  BlockPropertyError,
  figureProblems,
  headlineProblems,
  iconProblems,
  lineProblems,
  problemRules,
  spareOf,
  staleNumbers,
} from "@airdesign/taste"

import { layoutChecked, namedIds, shownProblems } from "./budget.js"
import type { DeckId } from "@airdesign/catalog"

import type { DeckHost, Unmeasured } from "./deck-host.js"
import { type Turns, turns } from "./hand-back.js"
import { madeInTab } from "./once-ids.js"
import { imageAssets, pictureSizes } from "./picture-sizes.js"
import { type Problem, spoken, worded } from "./problem-words.js"

const spareIn = (fold: doom.Doom) => (node: doom.NodeId, box: { x: number; y: number; w: number; h: number }) => {
  const origin = doom.propOf(fold.nodes.get(node), "origin")
  if (origin === undefined) return 0
  try {
    return spareOf(origin, doom.deckOf(fold), { w: box.w, h: box.h })
  } catch (error) {
    if (error instanceof doom.TreeRefused || error instanceof BlockPropertyError) return 0
    throw error
  }
}

export type Layout = "measured" | "untouched" | "fault" | Unmeasured
type Heavy = {
  readonly slide: doom.NodeId
  readonly texts?: number
  readonly chars?: number
  readonly connectors?: number
  readonly labels?: true
  readonly numbers?: true
  readonly undrawn?: true
}
export type Problems = {
  readonly problems: readonly Problem[]
  readonly layout: Layout
  readonly unread?: readonly doom.NodeId[]
  readonly heavy?: readonly Heavy[]
  readonly omitted?: Readonly<Record<string, number>>
  readonly pictures?: "unchecked"
}
type Shape = ReturnType<typeof doom.slideShape>
export type Laid = Problems & {
  readonly boxes?: ReadonlyMap<doom.NodeId, doom.Box>
  readonly shapes?: readonly Shape[]
}

const layoutCodes: ReadonlySet<string> = new Set([
  "overflow",
  "overlap",
  "off-slide",
  "small-text",
  "lone-word",
  "broken-word",
  "line-crosses-text",
  "line-behind-box",
  "line-crossing",
  "line-bends",
  "line-corner",
  "rule-crosses-text",
  "low-contrast",
  "empty-band",
  "title-number",
  "panel-number",
])

function namesOf(nodes: readonly doom.NodeId[]): string {
  const shown = nodes.slice(0, namedIds)
  const more = nodes.length - shown.length
  const heads = more > 0 ? shown : shown.slice(0, -1)
  const tail = more > 0 ? `${String(more)} more` : shown.at(-1)!
  return heads.length === 0 ? tail : `${heads.join(", ")} and ${tail}`
}

const counted = (count: number) => count.toLocaleString("en")

const words = {
  edit: "Each problem names what is off on a slide or off the deck's own choices, and the fix: fix it unless the person asked for it.",
  read: "Each problem names what is off on the slides read, and the fix: fix it unless the person asked for it.",
  clear: "Layout clear: no overflow, overlap, line crossings, off-slide or small text.",
  more: (count: number, where: string) => `${String(count)} more are not listed: ${where}.`,
  unread: (nodes: readonly doom.NodeId[]) => {
    const one = nodes.length === 1
    return `${namesOf(nodes)} ${one ? "has a character" : "have characters"} the deck's fonts lack, so ${one ? "its" : "their"} overflow and overlap are unknown. Check ${one ? "it" : "them"} by eye, or change the font or the ${one ? "character" : "characters"}.`
  },
  heavy: (all: readonly Heavy[]) => {
    const numbers = all.filter((each) => each.numbers === true).map(({ slide }) => slide)
    const blocks = all.filter((each) => each.undrawn === true).map(({ slide }) => slide)
    const single = blocks.length === 1
    const typed = [
      numbers.length === 0
        ? ""
        : `Numbers typed by hand into charts went unchecked against their data on ${namesOf(numbers)}: the slide has more charts with such numbers than one answer compares, so a number its data no longer gives may go unnamed. Check those labels by eye, or retype them with the chart's own numbers.`,
      blocks.length === 0
        ? ""
        : `${namesOf(blocks)} ${single ? "holds" : "hold"} more data than one block can draw, so ${single ? "it keeps its" : "they keep their"} last drawing and ${single ? "its" : "their"} numbers typed by hand went unchecked against ${single ? "its" : "their"} data. Split the data across blocks to draw ${single ? "it" : "them"} again.`,
    ]
      .filter(Boolean)
      .join(" ")
    const slides = all.filter((each) => each.numbers !== true && each.undrawn !== true)
    if (slides.length === 0) return typed
    const why = slides
      .slice(0, namedIds)
      .map(({ slide, texts, chars, connectors, labels }) =>
        texts !== undefined
          ? `${slide} has ${counted(texts)} text layers, more than the ${counted(layoutChecked.texts)} checked on one slide`
          : chars !== undefined
            ? `${slide} has ${counted(chars)} characters of text, more than the ${counted(layoutChecked.chars)} checked on one slide`
            : connectors !== undefined
              ? `${slide} has ${counted(connectors)} lines, more than the ${counted(layoutChecked.connectors)} checked on one slide`
              : labels !== undefined
                ? `${slide} has too many line labels crossing other lines to place in time`
                : `${slide} has too many layers on and over its text to compare in time`,
      )
    const more = slides.length - why.length
    const one = slides.length === 1
    const layout = `The layout went unchecked on ${one ? "one slide" : `${String(slides.length)} slides`}: ${why.join("; ")}${more > 0 ? `; and ${String(more)} more` : ""}. Overflow, overlap and picture problems there are unknown: split ${one ? "it" : "them"} across slides or remove layers.`
    return typed === "" ? layout : `${layout} ${typed}`
  },
  unchecked: {
    fonts: "the deck's fonts could not be read",
    time: "the fonts took too long to load; read the deck again in a moment",
    fault: "it could not be worked out",
  },
} as const

const unchecked = (layout: Exclude<Layout, "measured" | "untouched">) =>
  `The layout went unchecked: ${words.unchecked[layout]}. Overflow and overlap are unknown.`

export function layoutWords(problems: Problems): readonly string[] {
  if (problems.layout === "untouched") return []
  if (problems.layout !== "measured") return [unchecked(problems.layout)]
  const unread = problems.unread ?? []
  const heavy = problems.heavy ?? []
  if (unread.length > 0 || heavy.length > 0)
    return [...(unread.length > 0 ? [words.unread(unread)] : []), ...(heavy.length > 0 ? [words.heavy(heavy)] : [])]
  return problems.problems.some((found) => layoutCodes.has(found.code)) ? [] : [words.clear]
}

export const omittedCount = (problems: Pick<Problems, "omitted">) =>
  Object.values(problems.omitted ?? {}).reduce((sum, count) => sum + count, 0)

function shown(problems: Problems, lead: string, where: string): readonly string[] {
  const hidden = problems.problems.length - shownProblems + omittedCount(problems)
  return [
    ...(problems.problems.length === 0 ? [] : [lead]),
    ...(hidden > 0 ? [words.more(hidden, where)] : []),
    ...layoutWords(problems),
  ]
}

export const problemsNote = (problems: Problems) => shown(problems, words.edit, "get each slide this call touched")
export const readProblemsNote = (laid: Problems) => shown(laid, words.read, "get one slide at a time")

export function listed(
  problems: readonly Problem[],
): readonly Problem[] | readonly Pick<Problem, "code" | "node" | "note">[] {
  return problems
    .slice(0, shownProblems)
    .map((found) => (layoutCodes.has(found.code) ? { code: found.code, node: found.node, note: found.note } : found))
}

type Found = Parameters<typeof worded>[1][number]
type Look = ReturnType<typeof doom.deckOf>

type SlideCheck = {
  readonly look: Look
  readonly held: readonly (readonly [doom.Node | undefined, readonly doom.NodeId[] | undefined])[]
  readonly boxes: ReadonlyMap<doom.NodeId, doom.Box>
  readonly layout: readonly Found[]
  readonly pictured: readonly Found[]
  readonly unread: readonly doom.NodeId[]
  readonly heavy?: Heavy
  readonly shape?: Shape
}

const layersHeld = 50_000
const checks = new Map<string, SlideCheck>()
let heldLayers = 0

function heldOf(fold: doom.Doom, slide: doom.NodeId): SlideCheck["held"] {
  const held: [doom.Node | undefined, readonly doom.NodeId[] | undefined][] = []
  const walk = (id: doom.NodeId) => {
    const children = fold.children.get(id)
    held.push([fold.nodes.get(id), children])
    for (const child of children ?? []) walk(child)
  }
  walk(slide)
  return held
}

const personsOwn = (held: SlideCheck["held"]) => held.some(([node]) => node !== undefined && madeInTab(node.id))

function reachesOut(held: SlideCheck["held"]): boolean {
  const inside = new Set(held.flatMap(([node]) => (node === undefined ? [] : [node.id])))
  return held.some(([node]) => {
    const geometry = node === undefined ? undefined : doom.propOf(node, "geometry")
    return (
      geometry?.kind === "line" && [geometry.start, geometry.end].some((end) => "node" in end && !inside.has(end.node))
    )
  })
}

function stillHolds(check: SlideCheck, fold: doom.Doom, slide: doom.NodeId, look: Look): boolean {
  if (check.look.theme !== look.theme || check.look.size !== look.size || check.look.language !== look.language)
    return false
  const now = heldOf(fold, slide)
  return (
    now.length === check.held.length &&
    now.every(([node, kids], at) => {
      const [heldNode, heldKids] = check.held[at]!
      return node === heldNode && kids === heldKids
    })
  )
}

function forget(key: string): void {
  const was = checks.get(key)
  if (was === undefined) return
  checks.delete(key)
  heldLayers -= was.held.length
}

function keep(key: string, check: SlideCheck): void {
  forget(key)
  checks.set(key, check)
  heldLayers += check.held.length
  for (const each of checks.keys()) {
    if (heldLayers <= layersHeld || each === key) break
    forget(each)
  }
}

function weighed(
  fold: doom.Doom,
  slide: doom.NodeId,
  layers: readonly doom.NodeId[],
): { readonly heavy: Heavy } | { readonly chars: number } {
  let texts = 0
  let chars = 0
  let connectors = 0
  for (const id of layers) {
    const node = fold.nodes.get(id)
    if (doom.propOf(node, "geometry")?.kind === "line") connectors += 1
    const text = doom.propOf(node, "text")
    if (text === undefined) continue
    texts += 1
    chars += text.chars.length
  }
  if (texts > layoutChecked.texts) return { heavy: { slide, texts } }
  if (chars > layoutChecked.chars) return { heavy: { slide, chars } }
  if (connectors > layoutChecked.connectors) return { heavy: { slide, connectors } }
  return { chars }
}

type Fresh = { readonly slide: doom.NodeId; readonly layers: readonly doom.NodeId[] }

function measuredTogether(fresh: readonly (Fresh & { readonly chars: number })[]): readonly (readonly Fresh[])[] {
  const groups: Fresh[][] = []
  let room = 0
  for (const { chars, ...each } of fresh) {
    if (groups.length === 0 || chars > room) {
      groups.push([])
      room = layoutChecked.chars
    }
    groups.at(-1)!.push(each)
    room -= chars
  }
  return groups
}

export type Holds = (found: Found) => boolean

function keptOf(fold: doom.Doom, found: readonly Found[], holds: Holds, omitted: Record<string, number>): Found[] {
  const seen = new Map<string, number>()
  return found.filter((each) => {
    if (!holds(each) || !spoken(fold, each)) return false
    const count = (seen.get(each.code) ?? 0) + 1
    seen.set(each.code, count)
    if (count <= layoutChecked.kept) return true
    omitted[each.code] = (omitted[each.code] ?? 0) + 1
    return false
  })
}

type Measured = Exclude<Awaited<ReturnType<NonNullable<DeckHost["measure"]>>>, Unmeasured>
type Pictures = Awaited<ReturnType<typeof pictureSizes>>

async function checkSlide(
  fold: doom.Doom,
  slide: doom.NodeId,
  { measure, missing }: Measured,
  pictures: Pictures,
  look: Look,
  turn: Turns,
): Promise<SlideCheck> {
  const boxes = doom.solveLayout(fold, slide, measure)
  const held = heldOf(fold, slide)
  const unread = () => doom.unmeasuredTexts(fold, [slide], missing)
  if (fold.nodes.get(slide)?.type !== "slide") return { look, held, boxes, layout: [], pictured: [], unread: unread() }
  const dense = { look, held, boxes, layout: [], pictured: [], unread: [], heavy: { slide } }
  turn.spend(held.length)
  await turn.give()
  const placing = doom.resolveSlideSteps(fold, slide, measure, boxes, { limit: layoutChecked.labels })
  let given = 0
  let step = placing.next()
  while (step.done !== true) {
    turn.spend(Math.floor((step.value - given) / layoutChecked.stepsPerLayer))
    given = step.value - ((step.value - given) % layoutChecked.stepsPerLayer)
    await turn.give()
    step = placing.next()
  }
  const { layers, work } = step.value
  const spent = (steps: number) => turn.spend(held.length + Math.floor(steps / layoutChecked.stepsPerLayer))
  if (layers === "stopped") {
    turn.spend(layoutChecked.turn)
    return { ...dense, heavy: { slide, labels: true } }
  }
  spent(work - given)
  await turn.give()
  const { limit } = layoutChecked
  const laid = doom.slideLayoutChecked(fold, slide, layers, measure, problemRules, missing, { limit })
  spent(laid.work)
  if (laid.problems === "stopped") return dense
  await turn.give()
  const tally = { work: 0, limit }
  const lines = lineProblems(fold, layers, "reported", { tally })
  spent(tally.work)
  if (tally.work > tally.limit) return dense
  const shape =
    problemRules.shape === undefined
      ? undefined
      : doom.slideShape(fold, slide, layers, { ...problemRules.shape, spare: spareIn(fold) })
  const own = personsOwn(held)
  const band = shape?.band != null && !own ? [shape.band] : []
  const figures = shape === undefined || own ? [] : headlineProblems(fold, slide, layers, shape, look)
  return {
    look,
    held,
    boxes,
    layout: [
      ...figures,
      ...band,
      ...laid.problems,
      ...lines,
      ...accentBars(layers, look.theme, look.size).filter(({ certain }) => certain),
    ],
    pictured: doom.pictureProblems(fold, new Map([[slide, layers]]), pictures.sizes, problemRules, pictures.unread),
    unread: unread(),
    ...(shape === undefined ? {} : { shape }),
  }
}

export type Checked =
  | { readonly laid: Laid }
  | {
      readonly each: readonly SlideCheck[]
      readonly offStyle: readonly Problem[]
      readonly heavy?: readonly Heavy[]
      readonly blind: boolean
      readonly around: readonly Shape[]
    }

export async function layoutOf(
  host: DeckHost,
  deck: DeckId,
  fold: doom.Doom,
  touched: () => readonly doom.NodeId[],
  holds?: Holds,
): Promise<Laid> {
  return scoped(fold, await checkedOf(host, deck, fold, touched), holds)
}

export async function scoped(fold: doom.Doom, checked: Checked, holds: Holds = () => true): Promise<Laid> {
  if ("laid" in checked) return checked.laid
  try {
    const { each, offStyle, heavy, blind, around } = checked
    const turn = turns(layoutChecked.turn)
    const omitted: Record<string, number> = {}
    const layout: Problem[][] = []
    const pictured: Problem[][] = []
    const shapes = each.flatMap(({ shape }) => (shape === undefined ? [] : [shape]))
    const bands =
      problemRules.shape === undefined ? new Map() : doom.deckBands([...shapes, ...around], problemRules.shape)
    for (const check of each) {
      const band = check.shape === undefined ? undefined : bands.get(check.shape.slide)
      const layoutFound =
        band === undefined
          ? check.layout
          : [
              ...(band === null || personsOwn(check.held) ? [] : [band]),
              ...check.layout.filter(({ code }) => code !== "empty-band"),
            ]
      const kept = [keptOf(fold, layoutFound, holds, omitted), keptOf(fold, check.pictured, holds, omitted)]
      layout.push([...worded(fold, kept[0]!)])
      pictured.push([...worded(fold, kept[1]!)])
      const found = layoutFound.length + check.pictured.length
      turn.spend(Math.floor(found / layoutChecked.stepsPerLayer) + kept[0]!.length + kept[1]!.length)
      await turn.give()
    }
    return {
      problems: [...layout.flat(), ...pictured.flat(), ...offStyle],
      layout: "measured",
      boxes: new Map(each.flatMap(({ boxes }) => [...boxes])),
      shapes,
      unread: each.flatMap(({ unread }) => unread),
      ...(heavy === undefined ? {} : { heavy }),
      ...(Object.keys(omitted).length === 0 ? {} : { omitted }),
      ...(blind ? { pictures: "unchecked" as const } : {}),
    }
  } catch {
    return { problems: [], layout: "fault" }
  }
}

export async function checkedOf(
  host: DeckHost,
  deck: DeckId,
  fold: doom.Doom,
  touched: () => readonly doom.NodeId[],
): Promise<Checked> {
  try {
    const slides = touched()
    const stale = staleNumbers(fold, slides)
    const numbers = [
      ...stale.unchecked.map((slide) => ({ slide, numbers: true as const })),
      ...stale.undrawn.map((slide) => ({ slide, undrawn: true as const })),
    ]
    const offStyle = worded(fold, [...stale.found, ...iconProblems(fold, slides), ...figureProblems(fold, slides)])
    if (slides.length === 0 || host.measure === undefined) return { laid: { problems: offStyle, layout: "untouched" } }
    const look = doom.deckOf(fold)
    const found = new Map<doom.NodeId, SlideCheck>()
    for (const slide of slides) {
      const key = `${deck}/${slide}`
      const check = checks.get(key)
      if (check === undefined || !stillHolds(check, fold, slide, look)) continue
      found.set(slide, check)
      keep(key, check)
    }
    const heavy: Heavy[] = []
    const fresh = slides.flatMap((slide) => {
      if (found.has(slide)) return []
      const layers = [slide, ...doom.descendantsOf(fold, slide).map(({ id }) => id)]
      const weight = weighed(fold, slide, layers)
      if ("heavy" in weight) heavy.push(weight.heavy)
      return "heavy" in weight ? [] : [{ slide, layers, chars: weight.chars }]
    })
    let blind = false
    if (fresh.length > 0) {
      const pictures = await pictureSizes(
        host,
        deck,
        fold,
        fresh.map(({ slide }) => slide),
      )
      if (pictures.unchecked) blind = true
      const turn = turns(layoutChecked.turn)
      for (const group of measuredTogether(fresh)) {
        await turn.give()
        const measured = await host.measure(
          [fold],
          undefined,
          undefined,
          group.flatMap(({ layers }) => layers),
        )
        if (typeof measured === "string") return { laid: { problems: offStyle, layout: measured } }
        turn.spend(group.reduce((sum, { layers }) => sum + layers.length, 0))
        for (const { slide } of group) {
          await turn.give()
          const check = await checkSlide(fold, slide, measured, pictures, look, turn)
          found.set(slide, check)
          if (
            fold.nodes.get(slide)?.type === "slide" &&
            !reachesOut(check.held) &&
            imageAssets(fold, [slide]).every((asset) => pictures.sizes.has(asset))
          )
            keep(`${deck}/${slide}`, check)
        }
      }
    }
    const each = slides.flatMap((slide) => {
      const check = found.get(slide)
      return check === undefined ? [] : [check]
    })
    const skipped = slides.flatMap((slide) => {
      const check = found.get(slide)
      const weight = heavy.find((each) => each.slide === slide)
      return check?.heavy !== undefined ? [check.heavy] : weight === undefined ? [] : [weight]
    })
    const around = each.some(({ shape }) => shape?.items != null)
      ? doom.slidesOf(fold).flatMap(({ id }) => {
          const check = found.has(id) ? undefined : checks.get(`${deck}/${id}`)
          return check?.shape === undefined || !stillHolds(check, fold, id, look) ? [] : [check.shape]
        })
      : []
    const unweighed = numbers.filter(({ slide }) => !skipped.some((each) => each.slide === slide))
    const unchecked = [...skipped, ...unweighed]
    return { each, offStyle, ...(unchecked.length === 0 ? {} : { heavy: unchecked }), blind, around }
  } catch {
    return { laid: { problems: [], layout: "fault" } }
  }
}
