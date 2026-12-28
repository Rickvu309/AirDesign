import * as doom from "@airdesign/doom"
import { say, type Said } from "@airdesign/taste"

import { named } from "./layer-words.js"
import type { OperationContext } from "./operation.js"

type Edges = { readonly left: number; readonly right: number }
type Words = {
  readonly id: doom.NodeId
  readonly text: doom.Text
  readonly box: doom.Box
  readonly ink: Edges
  readonly wide: number
}

const nearest = 24
const margin = 0.04
const smallest = { share: 0.7, ofPicture: 0.026 } as const
const even = 0.06
const slip = 1
const tallest = 3.5
const middled = 0.15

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
  return { id, text, box, wide, ink: inkOf(box, Math.min(wide, box.w), text.paras[0]?.align) }
}

function widthAround(view: doom.Doom, button: doom.Node): number {
  const parent = holderOf(view, button.id)!
  return parent.type === "slide" ? doom.deckOf(view).size.w : (boxOf(view, parent.id)?.w ?? 0)
}

const beside = (one: doom.Box, other: doom.Box) => one.y < other.y + other.h && other.y < one.y + one.h

function roomBeside(view: doom.Doom, button: doom.Node, measure: doom.Measure): Edges {
  const [box, parent] = [boxOf(view, button.id)!, holderOf(view, button.id)!]
  const wide = widthAround(view, button)
  const kept = (gap: number, least = nearest) => Math.max(0, gap - least)
  const edge = parent.type === "slide" ? wide * margin : nearest
  const free = { left: kept(box.x, edge), right: kept(wide - box.x - box.w, edge) }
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

const isLow = (box: doom.Box, size: number) => box.h <= size * tallest

const formatsOf = (view: doom.Doom, ids: readonly doom.NodeId[]) => [
  ...new Set(ids.flatMap((id) => Object.keys(doom.propOf(view.nodes.get(id), "motion")?.shapes ?? {}))),
]

type Side = { readonly gap: number; readonly held: boolean }

function keptSides(old: Words, box: doom.Box, others: readonly doom.Box[], size: number): Edges | undefined {
  const align = old.text.paras[0]?.align ?? "left"
  const level = others.filter((other) => beside(old.box, other))
  const ends = level.map(({ x, w }) => x + w).filter((end) => end <= old.ink.left + slip)
  const begins = level.map(({ x }) => x).filter((begin) => begin >= old.ink.right - slip)
  const [from, until] = [Math.max(0, ...ends), Math.min(box.w, ...begins)]
  const kept = ({ gap, held }: Side) => (held ? gap : Math.min(gap, size))
  const [before, behind] = [old.ink.left - from, until - old.ink.right]
  const isAside = align === "center" && Math.abs(before - behind) > middled * (until - from)
  if (before < 0 || behind < 0 || isAside) return undefined
  return {
    left: from + kept({ gap: before, held: align === "left" }),
    right: box.w - until + kept({ gap: behind, held: align === "right" }),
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

const sizeOf = ({ text }: Words) => Math.max(...text.spans.map((span) => span.size ?? 0))

function fitting(view: doom.Doom, size: number, room: number, wide: number): number {
  const least = Math.max(size * smallest.share, doom.deckOf(view).size.h * smallest.ofPicture)
  return Math.min(size, Math.ceil(Math.max(least, Math.floor((size * room) / wide))))
}

const setSmaller = (name: Said, next: number, size: number) =>
  say`${name} is set at ${Math.round(next)} instead of ${size}, because its new words have no more room on their line.`

function coveredBy(view: doom.Doom, line: doom.Node, now: Words, measure: doom.Measure): doom.Node | undefined {
  const { box, text } = now
  const theme = doom.deckOf(view).theme
  const one = measure({ ...text, chars: text.chars.slice(0, 1), spans: text.spans.slice(0, 1) }, theme, null).h
  const until = box.y + measure(text, theme, box.w).h
  return shown(view, holderOf(view, line.id)!.id).find(({ id }) => {
    const other = boxOf(view, id)
    if (id === line.id || other === undefined || other.y < box.y + one / 2 || other.y >= until) return false
    return other.x < now.ink.right && now.ink.left < other.x + other.w
  })
}

async function roomOnLine(at: OperationContext, line: doom.Node, now: Words, measure: doom.Measure) {
  const under = coveredBy(at.view, line, now, measure)
  if (under === undefined) return
  const free = roomBeside(at.view, line, measure)
  const align = now.text.paras[0]?.align
  const each = Math.min(free.left, free.right, (now.wide - now.box.w) / 2)
  const more = Math.ceil(now.wide - now.box.w)
  const grown =
    align === "center"
      ? { left: each, right: each }
      : align === "right"
        ? { left: Math.min(more, free.left), right: 0 }
        : { left: 0, right: Math.min(more, free.right) }
  const [name, size] = [named(at.view, line.id), sizeOf(now)]
  const room = now.box.w + grown.left + grown.right
  const next = fitting(at.view, size, room, now.wide)
  if ((now.wide * next) / size > room + slip) {
    at.noted(() => [
      say`${name} needs a second line now, and it runs over ${named(at.view, under.id)}. Say it in fewer words.`,
    ])
    return
  }
  await at.edit({ op: "update", target: line.id, box: { x: now.box.x - grown.left, w: room } })
  if (next === size) return
  await at.edit({ op: "update", target: line.id, size: next })
  at.noted(() => [setSmaller(name, next, size)])
}

async function roomInButton(at: OperationContext, button: doom.Node, old: Words, now: Words, measure: doom.Measure) {
  const box = boxOf(at.view, button.id)!
  const label = now.id
  const size = sizeOf(now)
  const others = shown(at.view, button.id).flatMap(({ id }) => (id === label ? [] : (boxOf(at.view, id) ?? [])))
  const sides = keptSides(old, box, others, size)
  if (sides === undefined) return
  const { left, right } = sides
  const more = Math.ceil(now.wide + left + right - box.w)
  if (more <= 0 && now.wide <= now.box.w) return
  const [name, words] = [named(at.view, button.id), named(at.view, label)]
  if (formatsOf(at.view, [button.id, label]).length > 0) {
    at.noted(() => [
      say`${words} has longer words now, and ${name} has a place of its own in another format, so nothing was moved. Make room for the words in each format.`,
    ])
    return
  }
  const grown = more <= 0 ? { left: 0, right: 0 } : grownBy(at.view, button, roomBeside(at.view, button, measure), more)
  const wider = Math.floor(grown.left + grown.right)
  const room = box.w + wider - left - right
  const next = fitting(at.view, size, room, now.wide)
  if ((now.wide * next) / size > room + slip) {
    at.noted(() => [
      say`${words} no longer fits on one line of ${name}, and there is no room beside it. Say it in fewer words.`,
    ])
    return
  }
  if (wider > 0) await widened(at, button, old, { left: grown.left, right: wider - grown.left })
  await at.edit({ op: "update", target: label, box: { x: left, w: room } })
  if (next < size) await at.edit({ op: "update", target: label, size: next })
  at.noted(() => [
    ...(wider > 0
      ? [
          say`${name} is ${wider} px wider now, around its new words.`,
          "A button that grew stays as wide when its words get shorter.",
        ]
      : []),
    ...(next < size ? [setSmaller(words, next, size)] : []),
  ])
}

export async function roomForWords(at: OperationContext, was: doom.Doom, id: doom.NodeId): Promise<void> {
  const [node, holder] = [at.view.nodes.get(id), holderOf(at.view, id)]
  if (node === undefined || holder === undefined || doom.propOf(holder, "layout") !== undefined) return
  const measure = await at.measure([was, at.view])
  if (measure === undefined) return
  const [old, now] = [wordsOf(was, id, measure), wordsOf(at.view, id, measure)]
  if (old === undefined || now === undefined || old.wide > old.box.w + slip || now.text.chars.includes("\n")) return
  if (now.wide <= old.wide) return
  const button = buttonOf(at.view, id)
  const before = button && boxOf(was, button.id)
  if (button !== undefined && before !== undefined && isLow(before, sizeOf(now)))
    await roomInButton(at, button, old, now, measure)
  else if (now.wide > now.box.w + slip) await roomOnLine(at, node, now, measure)
}
