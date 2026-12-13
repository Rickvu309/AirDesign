import { paletteColorVars } from "@airdesign/doom"
import { choice, emphasis, emphases, text } from "../../tree/index.js"
import { definePart } from "../define-part.js"
import { pathColor } from "../line-layer.js"
import { originBox } from "../../tree/index.js"

export const swatch = definePart({
  name: "swatch",
  group: "mark",
  tier: "simple",
  props: {
    name: text("Swatch"),
    mark: choice(
      [
        "square",
        "part",
        "selected",
        "disc",
        "ring",
        "hollow",
        "band",
        "anchor",
        "path",
        "group",
        "highlighted-node",
        "near-critical-node",
      ],
      "square",
    ),
    color: choice(paletteColorVars, "accent1"),
    emphasis,
  },
  variants: emphases,
  settings: {
    size: "{part.swatch.size}",
    path: "{part.swatch.path}",
    band: "{part.swatch.band}",
    bandOpacity: "{part.swatch.bandOpacity}",
    disc: "{part.swatch.disc}",
    edge: "{part.swatch.outline}",
    selected: "{part.swatch.selected}",
    group: "{part.swatch.group}",
    highlight: { opacity: "{part.swatch.highlight.opacity}", weight: "{part.swatch.highlight.weight}" },
  },
  build: (
    { name, mark, color, emphasis },
    { size, path: outlineWeight, group, highlight, edge, selected, band, bandOpacity, disc },
  ) => {
    if (mark === "anchor") return { type: "frame", name }
    if (mark === "square")
      return {
        type: "shape",
        name,
        props: {
          box: originBox(size, size),
          sizing: { w: "fixed", h: "fixed" },
          fills: [
            {
              kind: "solid",
              color: { var: color },
              ...(emphasis === "muted" ? { opacity: highlight.opacity } : {}),
            },
          ],
        },
      }
    if (mark === "disc" || mark === "ring")
      return {
        type: "shape",
        name,
        props: {
          radius: disc,
          fills: mark === "disc" ? [{ kind: "solid", color: { var: "text" } }] : [],
          strokes: mark === "ring" ? [{ kind: "solid", color: { var: "text2" } }] : [],
          stroke: { weight: mark === "ring" ? edge : selected, align: "inside", dash: "solid" },
        },
      }
    if (mark === "band")
      return { type: "shape", name, props: { fills: [{ kind: "solid", color: band, opacity: bandOpacity }] } }
    if (mark === "hollow" || mark === "selected")
      return {
        type: "shape",
        name,
        props: {
          fills: [],
          strokes: [{ kind: "solid", color: { var: mark === "selected" ? pathColor : "text2" } }],
          stroke: {
            weight: mark === "selected" ? selected : edge,
            align: "inside",
            dash: "solid",
          },
        },
      }
    if (mark === "group" || mark === "near-critical-node")
      return {
        type: "shape",
        name,
        props: {
          ...(mark === "near-critical-node" ? { fills: [{ kind: "solid", color: { var: "background2" } }] } : {}),
          strokes: [{ kind: "solid", color: { var: "text2" } }],
          stroke: { weight: mark === "group" ? group : outlineWeight, align: "inside", dash: "dash" },
        },
      }
    const lit = mark === "highlighted-node"
    return {
      type: "shape",
      name,
      props: {
        fills: [
          lit
            ? { kind: "solid", color: { var: "accent1" }, opacity: highlight.opacity }
            : { kind: "solid", color: { var: "background2" } },
        ],
        ...(mark === "part"
          ? {}
          : {
              strokes: [{ kind: "solid", color: { var: "accent1" } }],
              stroke: { weight: lit ? highlight.weight : outlineWeight, align: "inside", dash: "solid" },
            }),
      },
    }
  },
})
