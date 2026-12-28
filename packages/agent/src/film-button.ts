import * as doom from "@airdesign/doom"

import { named } from "./layer-words.js"
import type { OperationContext } from "./operation.js"

type Edges = { readonly left: number; readonly right: number }
type Words = { readonly text: doom.Text; readonly box: doom.Box; readonly ink: Edges; readonly wide: number }

const nearest = 24
const smallest = { share: 0.7, ofPicture: 0.026 } as const
const even = 0.06
const slip = 1

const boxOf = (view: doom.Doom, id: doom.NodeId) => doom.propOf(view.nodes.get(id), "box")
const shown = (view: doom.Doom, id: doom.NodeId) =>
  doom.childrenOf(view, id).filter((node) => doom.propOf(node, "hidden") !== true)
const holderOf = (view: doom.Doom, id: doom.NodeId) => {
  const parent = doom.parentOf(view.nodes.get(id))?.id
  return parent === undefined ? undefined : view.nodes.get(parent)
}

function inkOf(box: doom.Box, wide: number, align: string | undefined): Edges {
  const left = box.x + (align === "center" ? (box.w - wide) / 2 : align === "right" ? box.w - wide : 0)
  return { left, right: left + wide }
}

function wordsOf(view: doom.Doom, id: doom.NodeId, measure: doom.Measure): Words | undefined {
  const [text, box] = [doom.propOf(view.nodes.get(id), "text"), boxOf(view, id)]
  if (text === undefined || box === undefined || text.chars.trim() === "") return undefined
  const wide = Math.ceil(measure(text, doom.deckOf(view).theme, null).w)
  return { text, box, wide, ink: inkOf(box, wide, text.paras[0]?.align) }
}

function widthAround(view: doom.Doom, button: doom.Node): number {
  const parent = holderOf(view, button.id)!
  return parent.type === "slide" ? doom.deckOf(view).size.w : (boxOf(view, parent.id)?.w ?? 0)
}

const beside = (one: doom.Box, other: doom.Box) => one.y < other.y + other.h && other.y < one.y + one.h

function roomBeside(view: doom.Doom, button: doom.Node, measure: doom.Measure): Edges {
  const [box, parent] = [boxOf(view, button.id)!, holderOf(view, button.id)!]
  const room = { left: box.x, right: widthAround(view, button) - box.x - box.w }
  const kept = (gap: number) => Math.max(0, gap - Math.min(gap, nearest))
  const free = { left: kept(room.left), right: kept(room.right) }
  for (const { id } of shown(view, parent.id)) {
    const other = boxOf(view, id)
    if (id === button.id || other === undefined || !beside(box, other)) continue
    const { left, right } = wordsOf(view, id, measure)?.ink ?? { left: other.x, right: other.x + other.w }
    if (right <= box.x + slip) free.left = Math.min(free.left, kept(box.x - right))
    if (left >= box.x + box.w - slip) free.right = Math.min(free.right, kept(left - box.x - box.w))
  }
  return free
}

function grownBy(view: doom.Doom, button: doom.Node, free: Edges, more: number): Edges {
  const box = boxOf(view, button.id)!
  const wide = widthAround(view, button)
  const [before, behind] = [box.x, wide - box.x - box.w]
  if (Math.abs(before - behind) <= even * wide) {
    const each = Math.min(more / 2, free.left, free.right)
    return { left: each, right: each }
  }
  return before < behind
    ? { left: 0, right: Math.min(more, free.right) }
    : { left: Math.min(more, free.left), right: 0 }
}

const opensItself = (node: doom.Node) =>
  (doom.propOf(node, "motion")?.moves ?? []).some(({ from, to, steps = [] }) =>
    [from, to, ...steps].some((pose) => pose?.w !== undefined || pose?.scaleX !== undefined),
  )

function buttonOf(view: doom.Doom, label: doom.NodeId): doom.Node | undefined {
  const holder = holderOf(view, label)
  if (holder?.type !== "frame" || holderOf(view, holder.id) === undefined) return undefined
  if (doom.propOf(holder, "layout") !== undefined || opensItself(holder)) return undefined
  const texts = doom.descendantsOf(view, holder.id).filter((node) => doom.propOf(node, "text") !== undefined)
  return texts.length === 1 ? holder : undefined
}

type Side = { readonly gap: number; readonly held: boolean }

function keptSides(old: Words, box: doom.Box, others: readonly doom.Box[], size: number): Edges {
  const align = old.text.paras[0]?.align ?? "left"
  const level = others.filter((other) => beside(old.box, other))
  const ends = level.map(({ x, w }) => x + w).filter((end) => end <= old.ink.left + slip)
  const begins = level.map(({ x }) => x).filter((begin) => begin >= old.ink.right - slip)
  const [from, until] = [Math.max(0, ...ends), Math.min(box.w, ...begins)]
  const kept = ({ gap, held }: Side) => (held ? gap : Math.min(gap, size))
  return {
    left: from + kept({ gap: old.ink.left - from, held: align === "left" }),
    right: box.w - until + kept({ gap: until - old.ink.right, held: align === "right" }),
  }
}

async function widened(at: OperationContext, button: doom.Node, old: Words, grown: Edges) {
  const box = boxOf(at.view, button.id)!
  const wider = grown.left + grown.right
  await at.edit({ op: "update", target: button.id, box: { x: box.x - grown.left, w: box.w + wider } })
  for (const { id } of shown(at.view, button.id)) {
    const each = boxOf(at.view, id)
    if (each === undefined) continue
    if (each.x >= old.ink.right - slip) await at.edit({ op: "update", target: id, box: { x: each.x + wider } })
    else if (each.x <= slip && each.w >= box.w - slip)
      await at.edit({ op: "update", target: id, box: { w: each.w + wider } })
  }
}

export async function roomForWords(at: OperationContext, was: doom.Doom, label: doom.NodeId): Promise<void> {
  const button = buttonOf(at.view, label)
  if (button === undefined || boxOf(was, button.id) === undefined) return
  const measure = await at.measure([was, at.view])
  if (measure === undefined) return
  const [old, now] = [wordsOf(was, label, measure), wordsOf(at.view, label, measure)]
  const box = boxOf(at.view, button.id)!
  if (old === undefined || now === undefined || old.wide > old.box.w + slip || now.text.chars.includes("\n")) return
  const size = Math.max(...now.text.spans.map((span) => span.size ?? 0))
  const others = shown(at.view, button.id).flatMap(({ id }) => (id === label ? [] : (boxOf(at.view, id) ?? [])))
  const { left, right } = keptSides(old, box, others, size)
  const more = Math.ceil(now.wide + left + right - box.w)
  if (left < 0 || right < 0 || now.wide <= old.wide || (more <= 0 && now.wide <= now.box.w)) return
  const grown = more <= 0 ? { left: 0, right: 0 } : grownBy(at.view, button, roomBeside(at.view, button, measure), more)
  const wider = Math.floor(grown.left + grown.right)
  if (wider > 0) await widened(at, button, old, { left: grown.left, right: wider - grown.left })
  const room = box.w + wider - left - right
  await at.edit({ op: "update", target: label, box: { x: left, w: room } })
  const least = Math.max(size * smallest.share, doom.deckOf(at.view).size.h * smallest.ofPicture)
  const next = Math.min(size, Math.max(least, Math.floor((size * room) / now.wide)))
  if (next < size) await at.edit({ op: "update", target: label, size: next })
  const name = named(at.view, button.id)
  at.swapped([
    ...(wider > 0 ? [`${name} is ${String(wider)} px wider now, so its new words keep the space around them.`] : []),
    ...(next < size
      ? [
          `The words in ${name} are set at ${String(next)} instead of ${String(size)}, because there is no more room beside it.`,
        ]
      : []),
    ...((now.wide * next) / size > room + slip ? [`The words in ${name} still need two lines. Say it in fewer.`] : []),
  ])
}
