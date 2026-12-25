import { fileWords } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import {
  block,
  BlockPropertyError,
  brandProblems,
  growthOf,
  markProblems,
  placeholderProblems,
  problemRulesOf,
  quote,
} from "@airdesign/taste"

import { parted } from "../advisories.js"
import { refused } from "../answer.js"
import { blockPictures, roomOf } from "../block-edit.js"
import { blockFreeBox } from "../block-free-box.js"
import { belowMinimum, grownToMinimum, leastSizing } from "../box-minimum.js"
import { layoutChecked, mostAsked, shownProblems } from "../budget.js"
import { handBackIfDrawn } from "../call-budget.js"
import { textWork } from "../agent-read.js"
import { turns } from "../hand-back.js"
import { blockIconRefusal } from "../icon-names.js"
import { pasteBox } from "../kit-paste.js"
import { defineOperation, limitOf, targeted, type OperationContext } from "../operation.js"
import { layoutWords } from "../problems-answer.js"
import { nounsOf, type Problem, worded } from "../problem-words.js"

const worstFirst = [
  "placeholder",
  "panel-number",
  "off-slide",
  "safe-area",
  "overflow",
  "overlap",
  "sound-cut",
  "balloon-on-face",
  "balloon-on-balloon",
  "balloon-order",
  "figure-sunk",
  "figure-unsupported",
  "figure-floating",
  "figure-buried",
  "figure-poking",
  "figure-arrow-buried",
  "figure-hairline-gap",
  "figure-detail-off",
  "figure-view-blocked",
  "figure-facets",
  "wavy-curve",
  "squeezed-chart",
  "drawing-small",
  "empty-band",
  "title-number",
  "low-contrast",
  "missing-image",
  "broken-word",
  "line-crosses-text",
  "rule-crosses-text",
  "line-behind-box",
  "small-text",
  "letter-one",
  "line-crossing",
  "lone-word",
  "body-gap",
  "source-moves",
  "low-resolution",
  "line-corner",
  "line-bends",
  "icon-off-style",
  "figure-label-hidden",
  "figure-pin-off",
  "figure-slabs",
  "em-dash",
  "middle-dot",
  "accent-bar",
]

const rank = (code: string) => (worstFirst.includes(code) ? worstFirst.indexOf(code) : worstFirst.length)

const layoutChecks = "overflow, overlap, off-slide, small text, broken words, contrast, lines, "
const pictureChecks = "pictures, "
const blind = {
  layout: "The layout went unchecked: this server cannot measure text. Overflow and overlap are unknown.",
  pictures: "Pictures went unchecked: the server could not read picture files.",
}
const ownChecks = "placeholder text, figures and sound effects, and advisories that never block"

const counted = (count: number, one: string) => `${String(count)} ${one}${count === 1 ? "" : "s"}`

const themed = ["fills", "strokes", "text", "radius"] as const

function ownChoices(view: doom.Doom, layers: readonly doom.NodeId[]): readonly Problem[] {
  const writes = layers.flatMap((node) =>
    themed.flatMap((prop) => {
      const value = doom.propOf(view.nodes.get(node), prop)
      return value === undefined ? [] : [{ node, prop, value }]
    }),
  )
  return worded(view, markProblems(view, writes))
}

type Scope = {
  readonly view: doom.Doom
  readonly slides: readonly doom.NodeId[]
  readonly where: string
  readonly inside?: ReadonlySet<string>
  readonly sketch?: true
  readonly deck?: true
}

async function answer(
  at: OperationContext,
  { view, slides, where, inside, sketch, deck }: Scope,
  shown = shownProblems,
) {
  const holds = (id: unknown) => inside === undefined || inside.has(id as string)
  const laid = await at.laid(
    slides,
    sketch === undefined ? undefined : view,
    inside === undefined ? undefined : (each) => holds(each.node) || ("with" in each && holds(each.with)),
  )
  const layers = slides.flatMap((slide) => doom.descendantsOf(view, slide).map(({ id }) => id)).filter(holds)
  const checking = placeholderProblems(view, slides)
  const turn = turns(layoutChecked.turn)
  let step = checking.next()
  while (step.done !== true) {
    turn.spend(textWork(step.value))
    await turn.give()
    step = checking.next()
  }
  const { shape } = problemRulesOf(doom.deckOf(view).size)
  const shaped = [...(shape === undefined ? [] : doom.shapeProblems(laid.shapes ?? [], shape)), ...step.value]
  const all = [
    ...laid.problems,
    ...(laid.advisories ?? []),
    ...ownChoices(view, layers),
    ...worded(view, shaped),
    ...(deck === undefined ? [] : worded(view, brandProblems(view))),
  ]
    .filter((each) => holds(each.node) || ("with" in each && holds(each.with)))
    .toSorted((a, b) => rank(a.code) - rank(b.code))
  const { problems: found, advisories } = parted(all)
  const unread = (laid.unread ?? []).filter(holds)
  const skipped = laid.heavy ?? []
  const measured = laid.layout === "measured" && skipped.length < slides.length
  const pictured = laid.pictures !== "unchecked"
  const room = Math.max(0, shown - found.length)
  const more: Record<string, number> = {}
  for (const { code } of [...found.slice(shown), ...advisories.slice(room)]) more[code] = (more[code] ?? 0) + 1
  for (const [code, count] of Object.entries({ ...laid.omitted, ...laid.advisoriesOmitted }))
    more[code] = (more[code] ?? 0) + count
  const note = [
    ...layoutWords({ ...laid, problems: found, unread }),
    ...(laid.layout === "untouched" && slides.length > 0 ? [blind.layout] : []),
    ...(pictured ? [] : [blind.pictures]),
  ].join(" ")
  const nameOf = (id: unknown) => doom.propOf(view.nodes.get(id as doom.NodeId), "name") || undefined
  const quoted = (id: string) => (nameOf(id) === undefined ? id : quote(nameOf(id)!))
  const named = (said: string) =>
    sketch === undefined
      ? said
      : [...new Set(said.match(/\bn:\d+\b/g))]
          .reduce(
            (words, id) => (nameOf(id) === undefined ? words : words.replaceAll(`${quote(nameOf(id)!)} (${id})`, id)),
            said,
          )
          .replace(/\bn:\d+\b/g, quoted)
  const told = ({ code, node, note: said }: Problem) => {
    const slide = sketch === undefined ? doom.slideOf(view, node as doom.NodeId) : undefined
    const name = nameOf(node)
    return {
      code,
      ...(sketch === undefined ? { node } : {}),
      ...(slide === undefined || slide === node ? {} : { slide }),
      ...(name === undefined ? {} : { name }),
      note: named(said),
    }
  }
  return {
    checked: `${where}: ${measured ? layoutChecks : ""}${measured && pictured ? pictureChecks : ""}${ownChecks}`,
    clean: measured && pictured && unread.length === 0 && skipped.length === 0 && found.length === 0,
    findings: found.slice(0, shown).map(told),
    ...(room === 0 || advisories.length === 0 ? {} : { advisories: advisories.slice(0, room).map(told) }),
    ...(found.length > shown || advisories.length > room ? { more } : {}),
    ...(note === "" ? {} : { note }),
  }
}

const layersIn = (view: doom.Doom, ids: readonly doom.NodeId[]) =>
  ids.reduce((sum, id) => sum + doom.descendantsOf(view, id).length, 0)

const slidesWhere = (view: doom.Doom, slides: readonly doom.NodeId[]) =>
  `${counted(slides.length, nounsOf(view).unit.one)}, ${counted(layersIn(view, slides), "layer")}`

const strayNote = (view: doom.Doom, field: string) =>
  `findings takes ${field} only with kind: "block", to draw a block before placing it, as in findings({ kind: "block", block: "agenda" }). For layers on the ${fileWords[doom.deckProduct(view)].file}, send target or targets.`

function onDeck(at: OperationContext, fields: Readonly<Record<string, unknown>>, shown: number | undefined) {
  const { view } = at
  const stray = ["kind", "block", "box"].find((field) => fields[field] !== undefined)
  if (stray !== undefined) return at.refuse(refused("field", { field: stray, note: strayNote(view, stray) }))
  const { targets } = targeted(fields) as { readonly targets: readonly unknown[] }
  if (targets.length === 0) {
    const slides = doom.slidesOf(view).map((slide) => slide.id)
    return answer(at, { view, slides, where: slidesWhere(view, slides), deck: true }, shown)
  }
  const nodes = targets.map((target) => at.node(target, fields.targets === undefined ? "target" : "targets"))
  const slides = [
    ...new Set(nodes.map((node) => (node.type === "slide" ? node.id : doom.slideOf(view, node.id)))),
  ].filter((slide) => slide !== undefined)
  if (nodes.every((node) => node.type === "slide"))
    return answer(at, { view, slides, where: slidesWhere(view, slides) }, shown)
  const inside = new Set<string>(
    nodes.flatMap((node) => [node.id, ...doom.descendantsOf(view, node.id).map(({ id }) => id)]),
  )
  const where = `${counted(nodes.length, "selected layer")} and ${counted(inside.size - nodes.length, "layer")} inside`
  return answer(at, { view, slides, where, inside }, shown)
}

async function apart(at: OperationContext, fields: Readonly<Record<string, unknown>>, shown: number | undefined) {
  const { kind: _kind, block: name, box: rawBox, limit: _limit, ...asked } = fields
  const deck = doom.deckOf(at.view)
  const { file, unit } = nounsOf(at.view)
  const blank = doom.doomFromTree({ ...deck, slides: [{ children: [] }] })
  const given = pasteBox(rawBox)
  if ("fields" in given) return at.refuse(given)
  const refuses = (field: string, note: string) => ({
    checked: `${String(name)}: what it takes`,
    clean: false,
    refuses: { field, note },
    findings: [],
  })
  let draws = () => false
  try {
    const props = await blockPictures(at, name, asked)
    draws = () => {
      try {
        block(name, props, deck)
        return true
      } catch {
        return false
      }
    }
    const drawn = (room?: Partial<doom.Props["box"]>, free?: number) =>
      block(name, props, { ...deck, room: roomOf(room), ...(free === undefined ? {} : { free }) })
    const freeBox = async () => {
      const natural = drawn()
      if (name === "figure" && asked.studio !== undefined) await handBackIfDrawn()
      return blockFreeBox(blank.doom, blank.slides[0]!, String(name), natural)
    }
    const least =
      given.box === undefined || !growthOf(name)
        ? undefined
        : grownToMinimum(
            leastSizing((w) => {
              try {
                return (drawn(w === undefined ? undefined : { w }).props as Partial<doom.Props>).sizing
              } catch (error) {
                if (error instanceof doom.TreeRefused || error instanceof BlockPropertyError) return undefined
                throw error
              }
            }, given.box.w),
            given.box,
            deck.size,
          )
    const placed = given.box === undefined ? await freeBox() : { box: least ?? given.box }
    if ("fields" in placed) return refuses("box", String(placed.fields.note))
    const { box } = placed
    const piece = drawn(box, "free" in placed ? (placed.free as number | undefined) : undefined)
    const refusal =
      blockIconRefusal(piece, asked, []) ?? belowMinimum(String(name), (piece.props as Partial<doom.Props>).sizing, box)
    if (refusal !== undefined) return refuses(String(refusal.fields.field), String(refusal.fields.note))
    const shaped = piece.props as doom.Props
    const sketch = doom.doomFromTree({
      ...deck,
      slides: [{ children: [{ ...piece, props: { ...shaped, box: { ...shaped.box, ...box } } }] }],
    })
    const slides = sketch.slides
    const where = `${String(name)}, drawn apart on a blank ${String(deck.size.w)}×${String(deck.size.h)} ${unit.one} in this ${file.one}'s style, ${counted(layersIn(sketch.doom, slides), "layer")}`
    return await answer(at, { view: sketch.doom, slides, where, sketch: true }, shown)
  } catch (error) {
    const props = error instanceof doom.TreeRefused || (error instanceof BlockPropertyError && error.field === "props")
    if (props && given.box !== undefined && draws())
      return refuses("box", `${String(name)} cannot be drawn in this box; keep it within the ${unit.one}.`)
    if (error instanceof doom.TreeRefused) return refuses("props", `${String(name)}: these values cannot be drawn.`)
    if (!(error instanceof BlockPropertyError)) throw error
    if (error.field === "block") return at.refuse(refused("field", { field: "block", note: error.message }))
    return refuses(error.field, error.message)
  }
}

export const findings = defineOperation({
  name: "findings",
  fields: ["target", "targets", "kind", "block", "box", "limit"],
  open: { kind: "block" },
  guide: "final-check",
  example: "findings({ target: slide })",
  run: (at, fields) => {
    const shown = limitOf(at, fields.limit, mostAsked.shownProblems)
    return fields.kind === "block" ? apart(at, fields, shown) : onDeck(at, fields, shown)
  },
})
