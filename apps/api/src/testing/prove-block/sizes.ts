import * as doom from "@airdesign/doom"

import {
  type Box,
  type Deck,
  type Fault,
  type Room,
  authors,
  bodyOf,
  built,
  decks,
  estimate,
  faultsOf,
  landed,
  onSlide,
  short,
  sizeFields,
  subtree,
  undone,
  verdict,
} from "./shared.js"

const paintedSize = (fold: doom.Doom, slide: doom.NodeId) => {
  const [root] = doom.resolveSlide(fold, slide, estimate)
  return { w: Math.round(root!.box.w), h: Math.round(root!.box.h) }
}

function rooms(deck: Deck): readonly (readonly [string, Room])[] {
  const body = bodyOf(deck)
  return [
    ["default", {}],
    ["short", { h: Math.round(body.h * 0.5) }],
    ["tall", { h: body.h }],
    ["narrow", { w: Math.round(body.w * 0.5) }],
    ["wide", { w: body.w }],
  ]
}

function resizes(name: string, deck: Deck, format: string, tree: doom.TreeNode): Fault[] {
  const { fold, slide, root } = onSlide(tree, deck)
  const box = { ...doom.propOf(root, "box")!, ...paintedSize(fold, slide) }
  const body = bodyOf(deck)
  const faults: Fault[] = []
  const was = subtree(fold, root.id)
  const least = doom.propOf(root, "sizing")
  const held = (w: number, h: number) => ({ w: Math.max(least?.minW ?? 1, w), h: Math.max(least?.minH ?? 1, h) })
  const sized = [
    ["smaller", held(Math.round(box.w * 0.6), Math.round(box.h * 0.6))],
    ["larger", held(Math.min(body.w, Math.round(box.w * 1.4)), Math.min(body.h, Math.round(box.h * 1.4)))],
  ] as const
  for (const [who, author] of [
    ["a person's resize", authors.person],
    ["an agent's update with a new box", authors.agent],
  ] as const)
    for (const [how, size] of sized) {
      const label = `${format}, ${who} ${how} to ${String(size.w)} x ${String(size.h)}`
      const landing = landed(fold, { op: "update", target: root.id, box: { ...box, ...size } }, author)
      if (typeof landing === "string") {
        faults.push({ what: `${label}: refused ${landing}`, input: { block: name, box: size } })
        continue
      }
      const found = faultsOf(landing.after, slide)
      if (found.length > 0) faults.push({ what: `${label}: ${found[0]!}`, input: { block: name, box: size } })
      const back = undone(fold, landing)
      if (typeof back === "string") faults.push({ what: `${label}, then undo: refused ${back}` })
      else if (!doom.sameValue(subtree(back, root.id), was))
        faults.push({ what: `${label}, then undo: the block differs from before` })
    }
  return faults
}

export function sizesBox(name: string): Box {
  const faults: Fault[] = []
  let tried = 0
  for (const { format, deck } of decks)
    for (const [label, room] of rooms(deck)) {
      tried += 1
      const drawn = built(name, {}, deck, room)
      const at = `${format} ${label}`
      if (drawn.kind === "broke") faults.push({ what: `${at}: throws ${short(drawn.note)}`, input: { room } })
      if (drawn.kind === "refused" && !sizeFields.has(drawn.field))
        faults.push({ what: `${at}: refused ${drawn.field}: ${short(drawn.note)}`, input: { room } })
      if (drawn.kind !== "drawn") continue
      const { fold, slide } = onSlide(drawn.tree, deck, room)
      const found = faultsOf(fold, slide)
      if (found.length > 0) faults.push({ what: `${at}: ${found[0]!}`, input: { room } })
      if (label === "default") faults.push(...resizes(name, deck, format, drawn.tree))
    }
  return verdict(
    "Sizes",
    `${String(tried + 8)} sizes and resizes`,
    faults,
    `${String(tried)} sizes in 2 slide sizes, 8 resizes each undone, quiet`,
  )
}
