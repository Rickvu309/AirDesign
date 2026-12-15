import { type Child, drawBlock, originBox, rowFrame } from "../../../tree/index.js"
import type { Kit } from "../../../parts/index.js"
import { type Lane, type Mark, inkOf, paperOf, ringOf, tints } from "./marks.js"
import { words } from "./words.js"

export function box(
  kit: Kit,
  name: string,
  action: string,
  lane: Lane,
  mark: Mark | undefined,
  grow: boolean,
  density: "large" | "regular" | "compact",
): Child {
  const tint = tints[lane]
  const inset =
    density === "large"
      ? "{space.200}"
      : lane === "customer"
        ? "{space.150}"
        : density === "compact"
          ? "{space.050}"
          : "{space.100}"
  return drawBlock({
    type: "frame",
    name,
    props: {
      box: originBox(0, "{sizing.serviceBlueprint.box}"),
      sizing: { w: "fill", h: grow ? "fill" : "fixed" },
      layout: {
        mode: "column",
        gap: 0,
        padding: {
          t: "{space.025}",
          r: inset,
          b: "{space.025}",
          l: inset,
        },
        align: "center-left",
      },
      fills: [paperOf(kit, tint, mark)],
      ...ringOf(mark, tint),
    },
    children: [
      words(`${name} words`, action, {
        size: density === "large" ? "{size.28}" : "{size.24}",
        color: inkOf(kit, lane),
      }),
    ],
  })
}

export function separator(kit: Kit, name: string, heavy: boolean, gap: `{${string}}`): Child {
  return rowFrame(`${name} band`, { sizing: { w: "fill", h: "hug" }, gap, align: "center-left" }, [
    words(`${name} name`, name, {
      align: "right",
      width: kit.number("{sizing.serviceBlueprint.band}"),
      size: "{size.24}",
      caps: true,
      bold: true,
    }),
    drawBlock({
      type: "shape",
      name,
      props: {
        box: originBox(0, 0),
        sizing: { w: "fill", h: "fixed" },
        geometry: { kind: "path", d: "M0 0H1" },
        fills: [],
        strokes: [{ kind: "solid", color: { var: "text" } }],
        stroke: {
          weight: heavy ? "{stroke.heavy}" : "{stroke.regular}",
          align: "center",
          dash: heavy ? "solid" : "dash",
        },
      },
    }),
  ])
}

export function arrow(
  name: string,
  from: string,
  to: string,
  direction: "next" | "down" | "up" | "both",
  lane: Lane,
): Child {
  return drawBlock({
    type: "shape",
    name,
    props: {
      strokes: [{ kind: "solid", color: tints[lane].color }],
      stroke: { weight: "{stroke.heavy}", align: "center", dash: "solid" },
      geometry: {
        kind: "line",
        start: { node: from as never, site: direction === "next" ? "r" : direction === "up" ? "t" : "b" },
        end: { node: to as never, site: direction === "next" ? "l" : direction === "up" ? "b" : "t" },
        route: "straight",
        arrows: [direction === "both" ? "arrow" : "none", "arrow"],
      },
    },
  })
}
