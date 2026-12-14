import type { Child, LayoutFrame, Place } from "../../tree/index.js"
import type { Kit } from "../../parts/index.js"

const fixed = { w: "fixed", h: "fixed" } satisfies Place["sizing"]

export function place(x: number, y: number, w: number, h: number) {
  return { box: { x, y, w, h, rotation: 0, flipH: false, flipV: false }, sizing: fixed, absolute: true }
}

export function shifted(child: Child, dx: number, dy: number): Child {
  const props = "props" in child ? child.props : undefined
  const box = props !== undefined && typeof props === "object" && "box" in props ? props.box : undefined
  const line = (props as { readonly geometry?: { readonly kind?: string } } | undefined)?.geometry?.kind === "line"
  if (line || box === undefined || typeof box !== "object" || typeof box.x !== "number" || typeof box.y !== "number")
    return child
  return { ...child, props: { ...props, box: { ...box, x: box.x + dx, y: box.y + dy } } } as Child
}

export function stageColumn(
  title: string,
  { x, w, h }: { readonly x: number; readonly w: number; readonly h: number },
  contentY: number,
  cards: readonly Child[],
  kit: Kit,
  {
    align = "left",
    indent,
    rise = 0,
    heading = true,
    inset: ownInset,
  }: {
    readonly inset: number
    readonly align?: "left" | "center"
    readonly indent?: number
    readonly rise?: number
    readonly heading?: boolean
  },
): readonly Child[] {
  const left = indent ?? ownInset
  const headingHeight = Math.ceil(kit.labelSize(title, "label").h)
  const label = kit.part(
    "label",
    { name: `${title} heading`, text: title, size: "small", emphasis: "muted", align },
    place(left, ownInset - rise, w - 2 * left, headingHeight),
  )
  return [
    {
      type: "frame",
      name: heading ? title : `${title} stage`,
      props: { ...place(x, 0, w, h), layout: { mode: "none" } },
      children: heading ? [label] : [],
    } satisfies LayoutFrame,
    ...cards.map((card) => shifted(card, x + ownInset, contentY)),
  ]
}
