import { choice, emphasis, emphases, text } from "../../tree/index.js"
import { definePart } from "../define-part.js"
import { iconLayer } from "../icon-layer.js"
import { textLayer } from "../text-layer.js"
import { columnFrame, noPadding, rowFrame, type TemplateProps } from "../../tree/index.js"

const outlines = { default: "text2", emphasised: "accent1", muted: "text2" } as const

const hugging = { w: "hug", h: "hug" } as const

export const boundary = definePart({
  name: "boundary",
  group: "container",
  tier: "simple",
  props: {
    name: text("Group"),
    emphasis,
    outline: choice(["dashed", "contents", "zone", "titled", "band"], "dashed"),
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
      iconWeight: "{part.boundary.zone.iconWeight}",
    },
    band: {
      radius: "{part.boundary.band.radius}",
      rule: "{part.boundary.band.rule}",
      opacity: "{part.boundary.band.opacity}",
      inset: "{part.boundary.band.inset}",
    },
  },
  build: ({ name, emphasis, outline, icon }, { weight, inset, gap, title, zone, band }, content, _kit, owner) => {
    if (outline === "contents") return { type: "frame", name, children: content }
    const strokes: TemplateProps["strokes"] = [{ kind: "solid", color: { var: outlines[emphasis] } }]
    const stroke = { weight, align: "inside", dash: "dash" } as const
    const useZoneHeading = outline === "zone" && (owner === "data-partitioning" || owner === "part page")
    const ink = useZoneHeading ? emphasis : "muted"
    const named = textLayer(
      { name: `${name} name`, text: name, emphasis: ink },
      {
        ...(outline === "band" ? { case: "upper" as const } : {}),
        style: useZoneHeading && emphasis === "muted" ? "caption" : "label",
        alignV: "center",
      },
    )
    const labeled = !useZoneHeading || name.trim() !== ""
    if (outline === "zone" || outline === "titled" || outline === "band") {
      const framed = outline === "zone"
      const heading = rowFrame(
        `${name} heading`,
        { sizing: { ...hugging, minH: zone.icon }, gap: zone.iconGap, align: "center-left" },
        [
          ...(icon === ""
            ? []
            : [iconLayer(`${name} icon`, icon, { side: zone.icon, weight: zone.iconWeight, color: "text2" })]),
          ...(labeled ? [{ ...named, props: { ...named.props, sizing: hugging } }] : []),
        ],
      )
      const frame = columnFrame(
        name,
        {
          sizing: hugging,
          gap: zone.gap,
          padding: framed
            ? { t: zone.inset, r: zone.inset, b: zone.inset, l: zone.inset }
            : outline === "band"
              ? { ...noPadding, t: zone.gap, b: band.inset }
              : noPadding,
          align: framed ? "top-left" : "top-center",
        },
        [...(labeled || icon !== "" ? [heading] : []), columnFrame(`${name} parts`, { sizing: hugging }, content)],
      )
      if (outline === "band")
        return {
          ...frame,
          props: {
            ...frame.props,
            radius: band.radius,
            fills: [{ kind: "solid", color: band.rule, opacity: band.opacity }],
          },
        }
      return framed ? { ...frame, props: { ...frame.props, strokes, stroke } } : frame
    }
    const frame = rowFrame(
      name,
      {
        gap,
        padding: { t: inset, r: inset, b: inset, l: inset },
        align: "center-left",
      },
      [
        { ...named, props: { ...named.props, sizing: { ...hugging, minW: title, maxW: title } } },
        rowFrame(`${name} parts`, { sizing: { w: "fill", h: "hug" }, gap, align: "center-center" }, content),
      ],
    )
    return { ...frame, props: { ...frame.props, strokes, stroke } }
  },
})
