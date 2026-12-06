import type * as doom from "@airdesign/doom"
import { colorXml, esc, type Emu } from "@/export/pptx-draw"

export type TextPlace = {
  readonly lines: readonly doom.ResolvedLine[]
  readonly source: doom.Text | undefined
  readonly insets: { readonly t: number; readonly r: number; readonly b: number; readonly l: number }
  readonly anchor: "top" | "center" | "bottom"
  readonly wrap: boolean
  readonly alpha: number
  readonly lang: string | undefined
}

export type TextKit = {
  readonly emu: Emu
  readonly points: (px: number) => number
  readonly link: (target: string) => string
}

const anchors = { top: "t", center: "ctr", bottom: "b" } as const
const aligns = { left: "l", center: "ctr", right: "r", justify: "just" } as const

function runXml(run: doom.ResolvedRun, text: string, place: TextPlace, kit: TextKit, tag: "a:rPr" | "a:endParaRPr") {
  const attributes = [
    place.lang === undefined ? "" : ` lang="${esc(place.lang)}"`,
    ` sz="${Math.max(100, Math.min(400_000, Math.round(kit.points(run.size) * 100)))}"`,
    run.bold ? ` b="1"` : ` b="0"`,
    run.italic ? ` i="1"` : "",
    run.underline ? ` u="sng"` : "",
    run.strike ? ` strike="sngStrike"` : "",
    run.tracking === 0 ? "" : ` spc="${Math.round(kit.points(run.tracking) * 100)}"`,
    ` dirty="0"`,
  ].join("")
  const face = esc(run.font)
  const link = tag === "a:rPr" && run.link !== undefined ? kit.link(run.link) : ""
  const look = `<a:solidFill>${colorXml(run.color, place.alpha)}</a:solidFill><a:latin typeface="${face}"/><a:ea typeface="${face}"/><a:cs typeface="${face}"/>${link}`
  if (tag === "a:endParaRPr") return `<a:endParaRPr${attributes}>${look}</a:endParaRPr>`
  return `<a:r><a:rPr${attributes}>${look}</a:rPr><a:t>${esc(text)}</a:t></a:r>`
}

type Paragraph = { readonly lines: doom.ResolvedLine[]; readonly para: doom.Para | undefined }

function paragraphsOf(place: TextPlace): readonly Paragraph[] {
  const source = place.source
  if (source === undefined) return place.lines.map((line) => ({ lines: [line], para: undefined }))
  const starts: number[] = []
  let at = 0
  for (const piece of source.chars.split("\n")) {
    starts.push(at)
    at += piece.length + 1
  }
  const out: Paragraph[] = starts.map((_, index) => ({ lines: [], para: source.paras[index] }))
  for (const line of place.lines) {
    let index = starts.length - 1
    while (index > 0 && starts[index]! > line.start) index -= 1
    out[index]?.lines.push(line)
  }
  return out.filter((paragraph) => paragraph.lines.length > 0)
}

function bulletXml(line: doom.ResolvedLine, place: TextPlace): string {
  const label = line.label
  if (label === undefined) return "<a:buNone/>"
  const number = /^(\d+)\.$/.exec(label.run.text)
  const color = `<a:buClr>${colorXml(label.run.color, place.alpha)}</a:buClr>`
  const font = `<a:buFont typeface="${esc(label.run.font)}"/>`
  if (number !== null) return `${color}${font}<a:buAutoNum type="arabicPeriod" startAt="${number[1]}"/>`
  return `${color}${font}<a:buChar char="${esc(label.run.text)}"/>`
}

function paragraphXml({ lines, para }: Paragraph, place: TextPlace, kit: TextKit): string {
  const first = lines[0]!
  const left = first.x - place.insets.l
  const label = first.label
  const indent = label === undefined ? 0 : label.x - first.x
  const spacing = Math.max(...lines.map((line) => line.h))
  const before = para?.spaceBefore ?? 0
  const after = para?.spaceAfter ?? 0
  const margins = `${left > 0 ? ` marL="${kit.emu(left)}"` : ""}${indent !== 0 ? ` indent="${kit.emu(indent)}"` : ""}`
  const level = para?.level === undefined || para.level === 0 ? "" : ` lvl="${Math.min(8, para.level)}"`
  const pPr =
    `<a:pPr algn="${aligns[first.align]}"${level}${margins}>` +
    `<a:lnSpc><a:spcPts val="${Math.round(kit.points(spacing) * 100)}"/></a:lnSpc>` +
    `<a:spcBef><a:spcPts val="${Math.round(kit.points(before) * 100)}"/></a:spcBef>` +
    `<a:spcAft><a:spcPts val="${Math.round(kit.points(after) * 100)}"/></a:spcAft>` +
    `${bulletXml(first, place)}</a:pPr>`
  const chars = place.source?.chars ?? ""
  const pieces: { run: doom.ResolvedRun; text: string }[] = []
  lines.forEach((line, index) => {
    for (const run of line.runs) pieces.push({ run, text: run.text })
    const next = lines[index + 1]
    const last = pieces.at(-1)
    if (next !== undefined && last !== undefined && next.start > line.end)
      pieces.push({ run: last.run, text: chars.slice(line.end, next.start) })
  })
  const merged: { run: doom.ResolvedRun; text: string }[] = []
  for (const piece of pieces) {
    const last = merged.at(-1)
    if (last !== undefined && sameLook(last.run, piece.run)) last.text += piece.text
    else merged.push({ ...piece })
  }
  const end = merged.at(-1)?.run ?? label?.run
  const runs = merged.map((piece) => runXml(piece.run, piece.text, place, kit, "a:rPr")).join("")
  return `<a:p>${pPr}${runs}${end === undefined ? "" : runXml(end, "", place, kit, "a:endParaRPr")}</a:p>`
}

const sameLook = (left: doom.ResolvedRun, right: doom.ResolvedRun) =>
  left.size === right.size &&
  left.font === right.font &&
  left.bold === right.bold &&
  left.italic === right.italic &&
  left.underline === right.underline &&
  left.strike === right.strike &&
  left.color === right.color &&
  left.tracking === right.tracking &&
  left.link === right.link

export function textBodyXml(place: TextPlace, kit: TextKit, tag = "p:txBody"): string {
  const { t, r, b, l } = place.insets
  const inset = (value: number) => kit.emu(Math.max(0, value))
  const paragraphs = paragraphsOf(place)
  const wraps = place.wrap && paragraphs.some((paragraph) => paragraph.lines.length > 1)
  const body =
    `<a:bodyPr wrap="${wraps ? "square" : "none"}" lIns="${inset(l)}" tIns="${inset(t)}" rIns="${inset(r)}" bIns="${inset(b)}" ` +
    `anchor="${anchors[place.anchor]}" rtlCol="0"><a:noAutofit/></a:bodyPr><a:lstStyle/>`
  const list = paragraphs.length === 0 ? "<a:p/>" : paragraphs.map((each) => paragraphXml(each, place, kit)).join("")
  return `<${tag}>${body}${list}</${tag}>`
}
