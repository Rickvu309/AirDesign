import * as doom from "@airdesign/doom"
import { iconProblems, lineProblems, problemRules } from "@airdesign/taste"

import { namedIds, shownProblems } from "./budget.js"
import type { DeckId } from "@airdesign/catalog"

import type { DeckHost, Unmeasured } from "./deck-host.js"
import { imageAssets, pictureSizes } from "./picture-sizes.js"
import { type Problem, worded } from "./problem-words.js"

export type Layout = "measured" | "untouched" | "fault" | Unmeasured
export type Problems = {
  readonly problems: readonly Problem[]
  readonly layout: Layout
  readonly unread?: readonly doom.NodeId[]
  readonly pictures?: "unchecked"
}
export type Laid = Problems & { readonly boxes?: ReadonlyMap<doom.NodeId, doom.Box> }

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
])

function namesOf(nodes: readonly doom.NodeId[]): string {
  const shown = nodes.slice(0, namedIds)
  const more = nodes.length - shown.length
  const heads = more > 0 ? shown : shown.slice(0, -1)
  const tail = more > 0 ? `${String(more)} more` : shown.at(-1)!
  return heads.length === 0 ? tail : `${heads.join(", ")} and ${tail}`
}

const words = {
  edit: "Each problem names what is off on a slide or off the deck's own choices, and the fix: fix it unless the person asked for it.",
  read: "Each problem names what is off on the slides read, and the fix: fix it unless the person asked for it.",
  clear: "Layout clear: no overflow, overlap, line crossings, off-slide or small text.",
  more: (count: number, where: string) => `${String(count)} more are not listed: ${where}.`,
  unread: (nodes: readonly doom.NodeId[]) => {
    const one = nodes.length === 1
    return `${namesOf(nodes)} ${one ? "has a character" : "have characters"} the deck's fonts lack, so ${one ? "its" : "their"} overflow and overlap are unknown. Check ${one ? "it" : "them"} by eye, or change the font or the ${one ? "character" : "characters"}.`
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
  if (unread.length > 0) return [words.unread(unread)]
  return problems.problems.some((found) => layoutCodes.has(found.code)) ? [] : [words.clear]
}

function shown(problems: Problems, lead: string, where: string): readonly string[] {
  const hidden = problems.problems.length - shownProblems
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

export async function layoutOf(
  host: DeckHost,
  deck: DeckId,
  fold: doom.Doom,
  touched: () => readonly doom.NodeId[],
): Promise<Laid> {
  try {
    const slides = touched()
    const offStyle = worded(fold, iconProblems(fold, slides))
    if (slides.length === 0 || host.measure === undefined) return { problems: offStyle, layout: "untouched" }
    const look = doom.deckOf(fold)
    const found = new Map<doom.NodeId, SlideCheck>()
    for (const slide of slides) {
      const key = `${deck}/${slide}`
      const check = checks.get(key)
      if (check === undefined || !stillHolds(check, fold, slide, look)) continue
      found.set(slide, check)
      keep(key, check)
    }
    const fresh = slides.filter((slide) => !found.has(slide))
    let blind = false
    if (fresh.length > 0) {
      const measured = await host.measure(
        [fold],
        undefined,
        undefined,
        fresh.flatMap((slide) => [slide, ...doom.descendantsOf(fold, slide).map(({ id }) => id)]),
      )
      if (typeof measured === "string") return { problems: offStyle, layout: measured }
      const { measure, missing } = measured
      const pictures = await pictureSizes(host, deck, fold, fresh)
      if (pictures.unchecked) blind = true
      for (const slide of fresh) {
        const boxes = doom.solveLayout(fold, slide, measure)
        const isSlide = fold.nodes.get(slide)?.type === "slide"
        const layers = isSlide ? doom.resolveSlide(fold, slide, measure, boxes) : undefined
        const check: SlideCheck = {
          look,
          held: heldOf(fold, slide),
          boxes,
          layout:
            layers === undefined
              ? []
              : [
                  ...doom.slideLayoutProblems(fold, slide, layers, measure, problemRules, missing),
                  ...lineProblems(fold, layers),
                ],
          pictured:
            layers === undefined
              ? []
              : doom.pictureProblems(fold, new Map([[slide, layers]]), pictures.sizes, problemRules, pictures.unread),
          unread: doom.unmeasuredTexts(fold, [slide], missing),
        }
        found.set(slide, check)
        if (
          isSlide &&
          !reachesOut(check.held) &&
          imageAssets(fold, [slide]).every((asset) => pictures.sizes.has(asset))
        )
          keep(`${deck}/${slide}`, check)
      }
    }
    const each = slides.map((slide) => found.get(slide)!)
    return {
      problems: [
        ...worded(fold, [...each.flatMap(({ layout }) => layout), ...each.flatMap(({ pictured }) => pictured)]),
        ...offStyle,
      ],
      layout: "measured",
      boxes: new Map(each.flatMap(({ boxes }) => [...boxes])),
      unread: each.flatMap(({ unread }) => unread),
      ...(blind ? { pictures: "unchecked" as const } : {}),
    }
  } catch {
    return { problems: [], layout: "fault" }
  }
}
