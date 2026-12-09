import type { Text, TextStyleName, TreeNode } from "@airdesign/doom"

type Settable = Exclude<NonNullable<TreeNode["props"]>, (...args: never[]) => unknown>
type Layout = NonNullable<Settable["layout"]>
type Sides = { readonly t: number; readonly r: number; readonly b: number; readonly l: number }
type Track = { readonly fr: number } | { readonly px: number } | "hug"

export type StyleSize = (style: TextStyleName) => number
type Type = { readonly sizeOf: StyleSize; readonly stepOf: (from: number, k: number) => number }

const sides = (was: Sides, k: number): Sides => ({ t: was.t * k, r: was.r * k, b: was.b * k, l: was.l * k })
const tracks = (all: readonly Track[], k: number): readonly Track[] =>
  all.map((track) => (typeof track === "object" && "px" in track ? { px: track.px * k } : track))

function layoutAt(layout: Layout, k: number): Layout {
  if (layout.mode === "none") return layout
  if (layout.mode === "plot") return { ...layout, padding: sides(layout.padding, k) }
  if (layout.mode === "grid")
    return {
      ...layout,
      gap: layout.gap * k,
      padding: sides(layout.padding, k),
      columns: tracks(layout.columns, k),
      rows: tracks(layout.rows, k),
    } as Layout
  if (layout.mode === "graph")
    return {
      ...layout,
      gap: layout.gap * k,
      rankGap: layout.rankGap * k,
      padding: sides(layout.padding, k),
      ...(layout.ranks === undefined ? {} : { ranks: tracks(layout.ranks, k) }),
    } as Layout
  return { ...layout, gap: layout.gap * k, padding: sides(layout.padding, k) }
}

function textAt(text: Text, k: number, type: Type): Text {
  const base = type.sizeOf(text.style)
  const covered = text.spans.at(-1)?.end ?? 0
  const stepped = (size: number) => type.stepOf(size, k)
  const spans = [
    ...text.spans.map((span) => {
      const size = stepped(span.size ?? base)
      return size === (span.size ?? base) ? span : { ...span, size }
    }),
    ...(covered < text.chars.length && stepped(base) !== base ? [{ end: text.chars.length, size: stepped(base) }] : []),
  ]
  const paras = text.paras.map((para) => ({
    ...para,
    ...(para.spaceBefore === undefined ? {} : { spaceBefore: para.spaceBefore * k }),
    ...(para.spaceAfter === undefined ? {} : { spaceAfter: para.spaceAfter * k }),
  }))
  return { ...text, spans, paras, ...(text.padding === undefined ? {} : { padding: sides(text.padding, k) }) }
}

const scaledFields = /^(layout|sizing|text|plot)\.|^box\.(x|y|w|h)$/

function propsAt(props: Settable, k: number, type: Type, root: boolean): Settable {
  const { bound, ...rest } = props as Settable & { readonly bound?: Readonly<Record<string, string>> }
  const sizing = props.sizing
  const box = props.box
  const fixedW = (sizing?.w ?? "fixed") === "fixed"
  const fixedH = (sizing?.h ?? "fixed") === "fixed"
  const scale = (value: number | undefined) => (value === undefined ? undefined : value * k)
  const kept = Object.entries(bound ?? {}).filter(([field]) => !scaledFields.test(field) || (root && field === "box.w"))
  return {
    ...rest,
    ...(kept.length === 0 ? {} : { bound: Object.fromEntries(kept) }),
    ...(props.layout === undefined ? {} : { layout: layoutAt(props.layout, k) }),
    ...(box === undefined || root
      ? {}
      : {
          box: {
            ...box,
            x: box.x * k,
            y: box.y * k,
            ...(fixedW ? { w: box.w * k } : {}),
            ...(fixedH ? { h: box.h * k } : {}),
          },
        }),
    ...(sizing === undefined
      ? {}
      : {
          sizing: {
            ...sizing,
            ...(sizing.minW === undefined || root ? {} : { minW: scale(sizing.minW) }),
            ...(sizing.maxW === undefined ? {} : { maxW: scale(sizing.maxW) }),
            ...(sizing.minH === undefined ? {} : { minH: scale(sizing.minH) }),
            ...(sizing.maxH === undefined ? {} : { maxH: scale(sizing.maxH) }),
          },
        }),
    ...(props.text === undefined ? {} : { text: textAt(props.text, k, type) }),
    ...(props.plot?.offset === undefined
      ? {}
      : {
          plot: {
            ...props.plot,
            offset: {
              ...(props.plot.offset.x === undefined ? {} : { x: props.plot.offset.x * k }),
              ...(props.plot.offset.y === undefined ? {} : { y: props.plot.offset.y * k }),
            },
          },
        }),
  } as Settable
}

export function zoomed(node: TreeNode, k: number, type: Type, root = true): TreeNode {
  const props = node.props ?? {}
  return {
    ...node,
    props: typeof props === "function" ? props : propsAt(props, k, type, root),
    ...(node.children === undefined ? {} : { children: node.children.map((child) => zoomed(child, k, type, false)) }),
  }
}
