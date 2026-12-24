import type { Layout, Props, Theme, TreeNode } from "@airdesign/doom"

import { fixedFacts } from "../tree/index.js"

type Settable = Exclude<NonNullable<TreeNode["props"]>, (...args: never[]) => unknown>
type Look = { readonly scale: number; readonly theme: Theme }
type Text = NonNullable<Settable["text"]>
type Grow = (value: number) => number

const measuredField =
  /^(?:box|sizing|radius|stroke\.(?:weight|sides)|layout\.(?:gap|rankGap|padding|columns|x|y)|text\.(?:padding|paras|spans\.\d+\.size)|geometry\.gap)(?:\.|$)/

const grownTo =
  (scale: number, parts: number): Grow =>
  (value) =>
    Math.round(value * scale * parts) / parts

function eachSide<T extends object>(sides: T, grow: Grow): T {
  return Object.fromEntries(
    Object.entries(sides).map(([side, value]) => [side, typeof value === "number" ? grow(value) : value]),
  ) as T
}

type Track = Extract<Layout, { mode: "grid" }>["columns"][number]
const track = (each: Track, grow: Grow): Track =>
  typeof each === "object" && "px" in each ? { px: grow(each.px) } : each

type Scale = Extract<Layout, { mode: "plot" }>["x"]
const banded = (scale: Scale, grow: Grow): Scale =>
  scale.kind === "band" && scale.max !== undefined ? { ...scale, max: grow(scale.max) } : scale

function layoutAt(layout: Layout, grow: Grow): Layout {
  switch (layout.mode) {
    case "none":
      return layout
    case "row":
    case "column":
      return { ...layout, gap: grow(layout.gap), padding: eachSide(layout.padding, grow) }
    case "grid":
      return {
        ...layout,
        columns: layout.columns.map((each) => track(each, grow)),
        rows: layout.rows.map((each) => track(each, grow)),
        gap: grow(layout.gap),
        padding: eachSide(layout.padding, grow),
      }
    case "plot":
      return {
        ...layout,
        x: banded(layout.x, grow),
        y: banded(layout.y, grow),
        padding: eachSide(layout.padding, grow),
      }
    case "graph":
      return {
        ...layout,
        ...(layout.ranks === undefined ? {} : { ranks: layout.ranks.map((each) => track(each, grow)) }),
        rankGap: grow(layout.rankGap),
        gap: grow(layout.gap),
        padding: eachSide(layout.padding, grow),
      }
  }
}

function textAt(text: Text, look: Look, grow: Grow): Text {
  const lettering = (value: number) =>
    Math.ceil(value * look.scale * fixedFacts.textPartsPerPixel - fixedFacts.half / fixedFacts.textPartsPerPixel) /
    fixedFacts.textPartsPerPixel
  const { size, tracking } = look.theme.textStyles[text.style]
  const spans = text.spans.length === 0 && text.chars !== "" ? [{ end: text.chars.length }] : text.spans
  return {
    ...text,
    spans: spans.map((span) => {
      const spaced = span.tracking ?? tracking
      return { ...span, size: lettering(span.size ?? size), ...(spaced === 0 ? {} : { tracking: lettering(spaced) }) }
    }),
    paras: text.paras.map(({ spaceBefore, spaceAfter, ...para }) => ({
      ...para,
      ...(spaceBefore === undefined ? {} : { spaceBefore: grow(spaceBefore) }),
      ...(spaceAfter === undefined ? {} : { spaceAfter: grow(spaceAfter) }),
    })),
    ...(text.padding === undefined ? {} : { padding: eachSide(text.padding, grow) }),
  }
}

type Geometry = Props["geometry"]
type End = Extract<Geometry, { kind: "line" }>["start"]
const endAt = (end: End, grow: Grow): End => ("node" in end ? end : { x: grow(end.x), y: grow(end.y) })

const geometryAt = (geometry: Geometry, grow: Grow): Geometry =>
  geometry.kind !== "line"
    ? geometry
    : {
        ...geometry,
        start: endAt(geometry.start, grow),
        end: endAt(geometry.end, grow),
        ...(geometry.channels === undefined
          ? {}
          : { channels: geometry.channels.map((each) => ({ ...each, at: grow(each.at) })) }),
        ...(geometry.gap === undefined ? {} : { gap: grow(geometry.gap) }),
      }

function radiusAt(radius: Props["radius"], grow: Grow): Props["radius"] {
  if (typeof radius === "number") return grow(radius)
  const [a, b, c, d] = radius
  return [grow(a), grow(b), grow(c), grow(d)]
}

const effectsAt = (effects: Props["effects"], grow: Grow): Props["effects"] =>
  typeof effects === "string"
    ? effects
    : effects.map((each) =>
        "radius" in each
          ? { ...each, radius: grow(each.radius) }
          : { ...each, x: grow(each.x), y: grow(each.y), blur: grow(each.blur), spread: grow(each.spread) },
      )

function sizingAt(sizing: Props["sizing"], grow: Grow, root: boolean): Props["sizing"] {
  const { minW, minH } = sizing
  const least = { ...(minW === undefined ? {} : { minW }), ...(minH === undefined ? {} : { minH }) }
  return { ...eachSide(sizing, grow), ...(root ? least : {}) }
}

function propsAt(props: Settable, look: Look, grow: Grow, root: boolean): Settable {
  const { box, sizing, layout, plot, stroke, radius, effects, geometry, text, bound, ...rest } = props
  const kept = Object.entries(bound ?? {}).filter(([field]) => !measuredField.test(field))
  return {
    ...rest,
    ...(box === undefined ? {} : { box: { ...box, x: grow(box.x), y: grow(box.y), w: grow(box.w), h: grow(box.h) } }),
    ...(sizing === undefined ? {} : { sizing: sizingAt(sizing, grow, root) }),
    ...(layout === undefined ? {} : { layout: layoutAt(layout, grow) }),
    ...(plot === undefined
      ? {}
      : { plot: plot.offset === undefined ? plot : { ...plot, offset: eachSide(plot.offset, grow) } }),
    ...(stroke === undefined
      ? {}
      : {
          stroke: {
            ...stroke,
            weight: grow(stroke.weight),
            ...(stroke.sides === undefined ? {} : { sides: eachSide(stroke.sides, grow) }),
          },
        }),
    ...(radius === undefined ? {} : { radius: radiusAt(radius, grow) }),
    ...(effects === undefined ? {} : { effects: effectsAt(effects, grow) }),
    ...(geometry === undefined ? {} : { geometry: geometryAt(geometry, grow) }),
    ...(text === undefined ? {} : { text: textAt(text, look, grow) }),
    ...(kept.length === 0 ? {} : { bound: Object.fromEntries(kept) }),
  }
}

export function drawnLarger(tree: TreeNode, look: Look, root = true): TreeNode {
  const { props } = tree
  const grow = grownTo(look.scale, fixedFacts.boxPartsPerPixel)
  return {
    ...tree,
    ...(props === undefined
      ? {}
      : {
          props:
            typeof props === "function"
              ? (ids) => propsAt(props(ids), look, grow, root)
              : propsAt(props, look, grow, root),
        }),
    ...(tree.children === undefined ? {} : { children: tree.children.map((each) => drawnLarger(each, look, false)) }),
  }
}
