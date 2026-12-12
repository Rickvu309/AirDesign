import * as doom from "@airdesign/doom"

import { startIds } from "../../doom/doom-start.js"
import type { Person, SharingStack } from "../sharing-stack.js"

export type Corner = {
  readonly name: string
  readonly shape: "lines" | "styled" | "wordy" | "han"
  readonly texts: number
  readonly perSlide: number
  readonly per: number
  readonly hub?: true
  readonly frames?: number
  readonly apart?: readonly string[]
}

const storedPerText = { lines: 9_200, styled: 17_900, wordy: 8_400, han: 7_000, line: 450 } as const
const fit = (each: number) => Math.floor((0.95 * doom.limits.deckBytes) / each)

export const corners: readonly Corner[] = [
  { name: "lines", shape: "lines", texts: fit(storedPerText.lines), perSlide: 5_000, per: 10 },
  { name: "styled", shape: "styled", texts: fit(storedPerText.styled), perSlide: 5_000, per: 10 },
  {
    name: "hub-styled",
    shape: "styled",
    texts: fit(storedPerText.styled + storedPerText.line),
    perSlide: 5_000,
    per: 20,
    hub: true,
  },
  {
    name: "hub-wordy",
    shape: "wordy",
    texts: fit(storedPerText.wordy + storedPerText.line),
    perSlide: 5_000,
    per: 20,
    hub: true,
  },
  { name: "group-wordy", shape: "wordy", texts: fit(storedPerText.wordy), perSlide: 5_000, per: 25, frames: 1 },
  { name: "han", shape: "han", texts: fit(storedPerText.han), perSlide: 5_000, per: 20 },
  { name: "wordy", shape: "wordy", texts: fit(storedPerText.wordy), perSlide: 5_000, per: 50 },
  { name: "deep-styled", shape: "styled", texts: 100, perSlide: 5_000, per: 10, frames: doom.limits.depth - 1 },
  {
    name: "slides",
    shape: "styled",
    texts: fit(storedPerText.styled),
    perSlide: Math.ceil(fit(storedPerText.styled) / doom.limits.slides),
    per: 10,
    apart: ["template-make", "template-publish", "template-use"],
  },
]

type Text = { chars: string; spans: object[]; paras: object[]; style: string; resize: string; alignV: string }

const textOf = (chars: string, spans: object[] = []): Text => ({
  chars,
  spans,
  paras: chars.split("\n").map(() => ({})),
  style: "body",
  resize: "height",
  alignV: "top",
})

function shaped(lines: number, spans: number): Text {
  const width = Math.floor(doom.limits.valueBytes / lines) - 2
  const chars = Array.from({ length: lines }, () => "a".repeat(width)).join("\n")
  const ends = [...new Set(Array.from({ length: spans }, (_, at) => Math.round(((at + 1) * chars.length) / spans)))]
  return textOf(
    chars,
    ends.map((end, at) => ({ end, ...(at % 2 === 0 ? { bold: true } : {}) })),
  )
}

const hanLetters = [..."見本資料計画報告項目説明内容成果目標方針市場顧客事業製品価値東京電力会社営業利益売上高前年比較"]

function han(): Text {
  let seed = 7
  const next = () => {
    seed = (seed * 1_103_515_245 + 12_345) % 2_147_483_648
    return hanLetters[seed % hanLetters.length]!
  }
  return textOf(Array.from({ length: 660 }, () => `${next()}${next()}${next()}`).join(" "))
}

export const textsOf: Record<Corner["shape"], () => Text> = {
  lines: () => shaped(doom.limits.paragraphs, 0),
  styled: () => shaped(doom.limits.paragraphs, doom.limits.spans),
  wordy: () => textOf("revenue grew in every region ".repeat(276).slice(0, doom.limits.valueBytes - 10)),
  han,
}

export const boxAt = (at: number) => ({
  x: 10 + (at % 1000),
  y: 10 + (at % 7) * 100,
  w: 400,
  h: 60,
  rotation: 0,
  flipH: false,
  flipV: false,
})

const after = (key: string | null) => doom.orderKeyBetween(key as never, null)

function hubWrites(count: number, last: string | null): object[][] {
  const writes: object[][] = [
    [
      { node: "h:0", prop: "type", value: "shape" },
      { node: "h:0", prop: "parent", value: { id: startIds.slide, at: after(last) } },
      { node: "h:0", prop: "box", value: { x: 900, y: 500, w: 80, h: 80, rotation: 0, flipH: false, flipV: false } },
    ],
  ]
  let at: string | null = after(after(last))
  for (let line = 0; line < count; line += 1) {
    at = after(at)
    const node = `l:${String(line)}`
    const geometry = {
      kind: "line",
      start: { node: "h:0", site: "c" },
      end: { node: `x:${String(line)}`, site: "t" },
      route: "elbow",
      arrows: ["none", "arrow"],
    }
    writes.push([
      { node, prop: "type", value: "shape" },
      { node, prop: "parent", value: { id: startIds.slide, at } },
      { node, prop: "box", value: { x: 0, y: 0, w: 10, h: 10, rotation: 0, flipH: false, flipV: false } },
      { node, prop: "geometry", value: geometry },
      { node, prop: "strokes", value: [{ kind: "solid", color: { var: "text" } }] },
    ])
  }
  return writes
}

function frameWrites(frames: number): { readonly writes: object[][]; readonly holder: string } {
  const writes: object[][] = []
  let holder: string = startIds.slide
  for (let at = 0; at < frames; at += 1) {
    const node = `y:${String(at)}`
    writes.push([
      { node, prop: "type", value: "frame" },
      { node, prop: "parent", value: { id: holder, at: after(null) } },
      { node, prop: "box", value: { x: 1, y: 1, w: 1800, h: 1000, rotation: 0, flipH: false, flipV: false } },
      ...(at % 2 === 0 ? [{ node, prop: "sizing", value: { w: "hug", h: "hug" } }] : []),
    ])
    holder = node
  }
  return { writes, holder }
}

export type Planted = {
  readonly deck: string
  readonly slides: readonly string[]
  readonly texts: number
  readonly note: string
}

export async function plant(stack: SharingStack, owner: Person, corner: Corner): Promise<Planted> {
  const deck = await stack.deckOf(owner)
  const text = textsOf[corner.shape]()
  const slides: string[] = [startIds.slide]
  const framed = frameWrites(corner.frames ?? 0)
  const writes = [...framed.writes]
  let holder = framed.holder
  let last: string | null = null
  let slideAt: string | null = after(null)
  for (let at = 0; at < corner.texts; at += 1) {
    if (at > 0 && at % corner.perSlide === 0) {
      slideAt = after(slideAt)
      holder = `z:${String(slides.length)}`
      slides.push(holder)
      writes.push([
        { node: holder, prop: "type", value: "slide" },
        { node: holder, prop: "parent", value: { id: startIds.row, at: slideAt } },
      ])
      last = null
    }
    last = after(last)
    const node = `x:${String(at)}`
    writes.push([
      { node, prop: "type", value: "shape" },
      { node, prop: "parent", value: { id: holder, at: last } },
      { node, prop: "box", value: boxAt(at) },
      { node, prop: "sizing", value: { w: "fixed", h: "hug" } },
      { node, prop: "text", value: text },
    ])
  }
  if (corner.hub === true) writes.push(...hubWrites(corner.texts, last))
  writes.push([
    { node: "z:999", prop: "type", value: "slide" },
    { node: "z:999", prop: "parent", value: { id: startIds.row, at: after(slideAt) } },
  ])
  let texts = 0
  for (let at = 0; at < writes.length; at += corner.per) {
    const piece = writes.slice(at, at + corner.per)
    const said = (await stack.edit(owner, deck, piece.flat() as never)) as { ok?: boolean }
    if (said.ok !== true) return { deck, slides, texts, note: JSON.stringify(said).slice(0, 300) }
    texts += piece.filter((each) => (each[0] as { node: string }).node.startsWith("x:")).length
  }
  return { deck, slides, texts, note: "" }
}
