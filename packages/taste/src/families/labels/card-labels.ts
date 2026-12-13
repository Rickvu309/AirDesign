import type { Child } from "../../tree/index.js"
import type { Kit } from "../../parts/index.js"

export type CardText = "symbol" | "compact-symbol" | "service" | "bracketed" | "labelled"

type Kind = {
  readonly name: string
  readonly type: string
  readonly technology: string
  readonly does: string
  readonly icon?: string | undefined
}

const vendors = /^(amazon|aws|azure|google|gcp|cloud|microsoft|apache)$/iu

function nameSaysProduct(name: string, technology: string) {
  const own = new Set(name.toLowerCase().split(/[^a-z0-9]+/u))
  return technology
    .split(/\s+/u)
    .filter((word) => word.length > 1 && !vendors.test(word))
    .some((word) => own.has(word.toLowerCase()))
}

export type KindRoom = { readonly kit: Kit; readonly width: number; readonly slack?: number }

export function labelledWords(part: Kind, room?: KindRoom) {
  const technology = part.technology.trim()
  const told = technology === "" || nameSaysProduct(part.name, technology)
  const kind = part.type.trim().toUpperCase()
  const product = told ? "" : technology.toUpperCase()
  const together = [kind, product].filter(Boolean).join(", ")
  const apart =
    kind !== "" &&
    product !== "" &&
    room !== undefined &&
    room.kit.labelSize(together, "caption").w + (room.slack ?? room.kit.labelSize("n", "caption").w) > room.width
  return { context: apart ? `${kind}\n${product}` : together, type: "", technology: "", does: part.does.trim() }
}

export function labelledCaption(part: Kind, room?: KindRoom) {
  const { context, does } = labelledWords(part, room)
  return [context, `**${part.name.trim()}**`, does].filter(Boolean).join("\n")
}

export const protocolWord = (over: string, cards: CardText = "labelled") =>
  cards === "labelled" ? `**${over.trim()}**` : `[${over.trim()}]`

export const linkKey = (what: string, how: string) => `${what} ${protocolWord(how)}`

export const labelled = (cards: CardText) => cards === "labelled"

export const marked = (icon = "") => icon.trim() !== ""

export const cardRoom = (kit: Kit, width: number, side: number, inset: number): KindRoom => ({
  kit,
  width: width - 2 * inset - side,
})

export function iconBeside<T extends Child>(node: T): T {
  if (!("props" in node) || node.type !== "frame") return node
  const layout = node.props?.layout
  if (typeof layout !== "object" || layout.mode !== "column") return node
  return { ...node, props: { ...node.props, layout: { ...layout, mode: "row", align: "center-left" } } } as T
}

export function besideHeight(
  caption: string,
  width: number,
  { inset, icon, gap }: { readonly inset: number; readonly icon: number; readonly gap: number },
  kit: Kit,
) {
  return Math.max(kit.labelSize(caption, "caption", width - 2 * inset - icon - gap).h, icon) + 2 * inset
}
