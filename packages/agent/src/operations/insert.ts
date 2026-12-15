import * as doom from "@airdesign/doom"
import { block, BlockPropertyError, growthOf, nearestOf, spareHeld, variablesOf } from "@airdesign/taste"

import { refused } from "../answer.js"
import { handBackIfDrawn } from "../call-budget.js"
import { blockPictures, expanded, roomOf } from "../block-edit.js"
import { blockFreeBox, freeBelow, spareBack, underTitle } from "../block-free-box.js"
import { belowMinimum, grownNote, grownToMinimum, leastSizing, roomOfParent } from "../box-minimum.js"
import { deckPicturesAndIcons, deckPlace, drawnFromDeck } from "../deck-redraw.js"
import { castProps, followCast, unnamedAlike } from "../cast.js"
import { peepVariety } from "../peep-variety.js"
import { blockIconRefusal } from "../icon-names.js"
import { pasteBox } from "../kit-paste.js"
import { defineOperation, roots, type OperationContext } from "../operation.js"

async function insertDeckBlock(at: OperationContext, fields: Readonly<Record<string, unknown>>) {
  const { kind: _kind, block: name, parent, box: rawBox, ...asked } = fields
  const given = pasteBox(rawBox)
  if ("fields" in given) at.refuse(given)
  const props = await deckPicturesAndIcons(at, String(name), asked)
  const drawn = deckPlace(at.view, String(name), props)
  if ("note" in drawn) return at.refuse(refused("field", { field: "block", note: drawn.note }))
  const unknownIcon = blockIconRefusal(drawn.next, asked, [])
  if (unknownIcon !== undefined) at.refuse(unknownIcon)
  const into = at.node(parent, "parent")
  const placed = given.box === undefined ? blockFreeBox(at.view, into.id, String(name), drawn.next) : { box: given.box }
  if ("fields" in placed) at.refuse(placed)
  return roots(at, await at.step({ op: "paste", parent: into.id, piece: drawn.next, box: placed.box }))
}

function spotOf(box: Partial<doom.Props["box"]>, natural: () => doom.TreeNode | undefined) {
  if (box.x === undefined || box.y === undefined || box.h !== undefined) return undefined
  const w = box.w ?? (natural()?.props as doom.Props | undefined)?.box.w
  return w === undefined ? undefined : { x: box.x, y: box.y, w }
}

async function insertBlock(at: OperationContext, fields: Readonly<Record<string, unknown>>) {
  const { kind: _kind, block: name, parent, box: rawBox, ...asked } = fields
  if (typeof name === "string" && drawnFromDeck({ block: name, props: {} })) return insertDeckBlock(at, fields)
  const near = nearestOf(name, asked)
  const cast = castProps(at.view, String(name), near.props)
  const pictured = await blockPictures(at, name, cast.props)
  const pasted = pasteBox(rawBox)
  if ("fields" in pasted) at.refuse(pasted)
  const into = at.node(parent, "parent")
  const variety = peepVariety(at.view, into.id, name, asked, pictured)
  const props = variety.props
  const drawn = (room?: Partial<doom.Props["box"]>, free?: number, top = false) =>
    expanded(at, "block", String(name), ({ theme, size, values }) =>
      block(name, props, {
        theme,
        size,
        values,
        room: roomOf(room),
        ...(free === undefined ? {} : { free }),
        ...(top ? { top } : {}),
      }),
    )
  const attempts = new Map<string, doom.TreeNode | undefined>()
  const keyOf = (room: Partial<doom.Props["box"]> | undefined, anchor: boolean) =>
    JSON.stringify([roomOf(room), anchor])
  const attempt = (room: Partial<doom.Props["box"]> | undefined, anchor: boolean) => {
    try {
      const { theme, size, values } = doom.deckOf(at.view)
      return block(name, props, { theme, size, values, room: roomOf(room), top: anchor })
    } catch (error) {
      if (error instanceof doom.TreeRefused || error instanceof BlockPropertyError) return undefined
      throw error
    }
  }
  const tried = (room?: Partial<doom.Props["box"]>, anchor = false) => {
    const key = keyOf(room, anchor)
    if (!attempts.has(key)) attempts.set(key, attempt(room, anchor))
    return attempts.get(key)
  }
  const sizingOf = (tree: doom.TreeNode | undefined) => (tree?.props as Partial<doom.Props> | undefined)?.sizing
  const whole = pasted.box === undefined || !growthOf(name) ? undefined : tried(pasted.box)
  const fits = whole !== undefined && belowMinimum(String(name), sizingOf(whole), pasted.box) === undefined
  const least =
    pasted.box === undefined || !growthOf(name) || fits
      ? undefined
      : grownToMinimum(
          leastSizing((w) => sizingOf(tried(w === undefined ? undefined : { w })), pasted.box.w),
          pasted.box,
          roomOfParent(at.view, into.id),
        )
  const given = least === undefined ? pasted : { box: least }
  let natural: doom.TreeNode | undefined
  const own = () => (natural ??= drawn())
  const free = async () => {
    const piece = own()
    if (name === "figure" && asked.studio !== undefined) await handBackIfDrawn()
    return blockFreeBox(at.view, into.id, String(name), piece)
  }
  const spot = given.box === undefined ? undefined : spotOf(given.box, () => tried())
  const first = given.box === undefined ? await free() : { box: given.box }
  const spare =
    spot !== undefined ? spareBack(at.view, into.id, spot) : "fields" in first ? spareHeld(at.view, into.id) : undefined
  if (spare !== undefined) await at.edit({ op: "update", target: spare.target, box: { h: spare.h } })
  const reach = spot === undefined ? undefined : freeBelow(at.view, into.id, spot)
  const placed =
    reach !== undefined && spot !== undefined
      ? { box: { ...spot, h: reach } }
      : spare === undefined || spot !== undefined
        ? first
        : await free()
  if ("fields" in placed) at.refuse(placed)
  const top = spot !== undefined ? underTitle(at.view, into.id, spot) : "top" in placed && placed.top === true
  const reached =
    reach !== undefined
      ? tried(placed.box, top)
      : "free" in placed
        ? drawn(placed.box, placed.free, top)
        : (attempts.get(keyOf(placed.box, top)) ?? drawn(placed.box, undefined, top))
  const reachedSizing = sizingOf(reached)
  const back =
    reach !== undefined &&
    (reached === undefined ||
      reachedSizing?.h === "hug" ||
      belowMinimum(String(name), reachedSizing, placed.box) !== undefined)
  const chosen = back && given.box !== undefined ? given.box : placed.box
  const piece = back || reached === undefined ? drawn(chosen) : reached
  const shaped = piece.props as Partial<doom.Props>
  const shorter = top && shaped.sizing?.h === "fixed" && shaped.box !== undefined && shaped.box.h < (chosen.h ?? 0)
  const box = shorter ? { ...chosen, h: shaped.box!.h } : chosen
  const unknownIcon = blockIconRefusal(piece, asked, [])
  if (unknownIcon !== undefined) at.refuse(unknownIcon)
  const { theme, size, values } = doom.deckOf(at.view)
  const layout = { block: String(name), variables: variablesOf(theme, size, values) }
  const short = belowMinimum(String(name), (piece.props as Partial<doom.Props>).sizing, box, layout)
  if (short !== undefined) at.refuse(short)
  const added = roots(at, await at.step({ op: "paste", parent: into.id, piece, box }))
  await followCast(at, String(name), cast.changed, added[0])
  at.swapped([
    ...near.notes,
    ...cast.notes,
    ...(variety.note === undefined ? [] : [variety.note]),
    ...unnamedAlike(at.view, String(name), added[0]),
    ...(least === undefined || added[0] === undefined ? [] : [grownNote(String(name), added[0], box)]),
  ])
  return added
}

async function givenBack(at: OperationContext, fields: Readonly<Record<string, unknown>>) {
  const box = fields.box as Partial<doom.Props["box"]> | undefined
  const into = typeof fields.parent === "string" ? at.view.nodes.get(fields.parent as doom.NodeId) : undefined
  if (into === undefined || fields.hidden === true || box === undefined) return
  const { x, y, w } = box
  if (typeof x !== "number" || typeof y !== "number" || typeof w !== "number") return
  const spare = spareBack(at.view, into.id, { x, y, w })
  if (spare !== undefined) await at.edit({ op: "update", target: spare.target, box: { h: spare.h } })
}

async function inserted(at: OperationContext, fields: Readonly<Record<string, unknown>>) {
  if (fields.kind === "block") return insertBlock(at, fields)
  if (fields.kind !== "slide") await givenBack(at, fields)
  const added = await at.edit({ ...fields, op: "insert" })
  if (fields.kind !== "slide") return roots(at, added)
  return added.filter((id) => at.view.nodes.get(id)?.type === "slide")
}

const looks: readonly string[] = doom.lookNames

export const insert = defineOperation({
  name: "insert",
  fields: ["parent", "kind", "block", "after", "group", ...looks],
  writes: true,
  open: { kind: "block" },
  example: 'insert({ parent: slide, kind: "text", text: "Revenue grew 12%", box: { x: 120, y: 300, w: 900, h: 80 } })',
  run: async (at, fields) => {
    const ids = await inserted(at, fields)
    at.named(fields.name, ids)
    return ids[0]
  },
})
