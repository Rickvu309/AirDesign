import { choice, emphasis, emphases, text } from "../block-props.js"
import type { TemplateNode } from "../block-tree.js"
import { definePart } from "./define-part.js"
import { textLayer } from "./text-layer.js"

const outlines = { default: "text2", emphasised: "accent1", muted: "text2" } as const

const hugging = { w: "hug", h: "hug" } as const

function zoneIcon(name: string, icon: string, side: `{${string}}`, weight: `{${string}}`): TemplateNode {
  const packed = icon.includes("/") && !icon.startsWith("lucide/")
  return {
    type: "shape",
    name: `${name} icon`,
    props: {
      geometry: { kind: "icon", name: icon.includes("/") ? icon : `lucide/${icon}` },
      box: { x: 0, y: 0, w: side, h: side, rotation: 0, flipH: false, flipV: false },
      sizing: { w: "fixed", h: "fixed" },
      ...(packed
        ? {}
        : {
            strokes: [{ kind: "solid", color: { var: "text2" } }],
            stroke: { weight, align: "center", dash: "solid" },
          }),
    },
  }
}

export const boundary = definePart({
  name: "boundary",
  group: "container",
  tier: "simple",
  props: {
    name: text("Group"),
    emphasis,
    outline: choice(["dashed", "contents", "zone", "titled"], "dashed"),
    icon: text(""),
  },
  variants: emphases,
  settings: {
    weight: "{part.boundary.weight}",
    inset: "{part.boundary.inset}",
    gap: "{part.boundary.gap}",
    title: "{part.boundary.title}",
    zone: {
      inset: "{part.boundary.zone.inset}",
      gap: "{part.boundary.zone.gap}",
      icon: "{part.boundary.zone.icon}",
      iconGap: "{part.boundary.zone.iconGap}",
      iconWeight: "{stroke.icon}",
    },
  },
  build: ({ name, emphasis, outline, icon }, { weight, inset, gap, title, zone }, content) => {
    if (outline === "contents") return { type: "frame", name, children: content }
    const named = textLayer(
      { name: `${name} name`, text: name, emphasis: "muted" },
      { style: "label", alignV: "center" },
    )
    if (outline === "zone" || outline === "titled") {
      const framed = outline === "zone"
      return {
        type: "frame",
        name,
        props: {
          sizing: hugging,
          ...(framed
            ? {
                strokes: [{ kind: "solid", color: { var: outlines[emphasis] } }],
                stroke: { weight, align: "inside", dash: "dash" },
              }
            : {}),
          layout: {
            mode: "column",
            gap: zone.gap,
            padding: framed
              ? { t: zone.inset, r: zone.inset, b: zone.inset, l: zone.inset }
              : { t: 0, r: 0, b: 0, l: 0 },
            align: framed ? "top-left" : "top-center",
          },
        },
        children: [
          {
            type: "frame",
            name: `${name} heading`,
            props: {
              sizing: { ...hugging, minH: zone.icon },
              layout: { mode: "row", gap: zone.iconGap, padding: { t: 0, r: 0, b: 0, l: 0 }, align: "center-left" },
            },
            children: [
              ...(icon === "" ? [] : [zoneIcon(name, icon, zone.icon, zone.iconWeight)]),
              { ...named, props: { ...named.props, sizing: hugging } },
            ],
          },
          {
            type: "frame",
            name: `${name} parts`,
            props: {
              sizing: hugging,
              layout: { mode: "column", gap: 0, padding: { t: 0, r: 0, b: 0, l: 0 }, align: "top-left" },
            },
            children: content,
          },
        ],
      }
    }
    return {
      type: "frame",
      name,
      props: {
        strokes: [{ kind: "solid", color: { var: outlines[emphasis] } }],
        stroke: { weight, align: "inside", dash: "dash" },
        layout: { mode: "row", gap, padding: { t: inset, r: inset, b: inset, l: inset }, align: "center-left" },
      },
      children: [
        { ...named, props: { ...named.props, sizing: { w: "hug", h: "hug", minW: title, maxW: title } } },
        {
          type: "frame",
          name: `${name} parts`,
          props: {
            sizing: { w: "fill", h: "hug" },
            layout: { mode: "row", gap, padding: { t: 0, r: 0, b: 0, l: 0 }, align: "center-center" },
          },
          children: content,
        },
      ],
    }
  },
})
