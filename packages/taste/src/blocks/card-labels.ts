import type { Child } from "../block-tree.js"
import type { Kit } from "../parts/define-part.js"

export type CardText = "bracketed" | "labelled"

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

const productIcon = (icon = "") => icon.includes("/") && !icon.startsWith("lucide/")

export function labelledWords(part: Kind) {
  const technology = part.technology.trim()
  const told = productIcon(part.icon) || technology === "" || nameSaysProduct(part.name, technology)
  const context = [part.type.trim(), told ? "" : technology].filter(Boolean).join(" · ").toUpperCase()
  return { context, type: "", technology: "", does: part.does.trim() }
}

export function labelledCaption(part: Kind) {
  const { context, does } = labelledWords(part)
  return [context, `**${part.name.trim()}**`, does].filter(Boolean).join("\n")
}

export function protocolWord(over: string, cards: CardText) {
  return cards === "labelled" ? `**${over.trim()}**` : `[${over.trim()}]`
}

export function linkKey(what: string, how: string, cards: CardText) {
  return `${what} ${protocolWord(how, cards)}`
}

export const labelled = (cards: CardText | undefined) => cards === "labelled"

export const marked = (icon = "") => icon.trim() !== ""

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
