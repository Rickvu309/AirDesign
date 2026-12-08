import { choice, emphasis, emphases, filled, text } from "../../block-props.js"
import { definePart } from "../define-part.js"
import { panelLayer } from "../panel-layer.js"
import { textLayer } from "../text-layer.js"
import { columnFrame, noPadding } from "../../block-tree.js"

export const titledBox = definePart({
  name: "titled-box",
  group: "container",
  tier: "simple",
  props: {
    name: text("Box"),
    title: filled("Financial impact"),
    emphasis,
    size: choice(["regular", "small", "caption"], "regular"),
    spacing: choice(["regular", "compact", "fields", "list"], "regular"),
    treatment: choice(["strip", "panel", "ruled", "inset"], "strip"),
  },
  variants: emphases,
  settings: {
    insetFace: { fill: "background2", outline: "accent1", weight: "{part.titled-box.inset.weight}" },
    ruled: { gap: "{part.titled-box.ruled.gap}", inset: "{part.titled-box.ruled.inset}" },
    styles: { regular: "body", small: "body2", caption: "caption" },
    radius: "{part.titled-box.radius}",
    weight: "{part.titled-box.weight}",
    spacing: {
      regular: { inset: "{part.titled-box.inset}", strip: "{part.titled-box.strip}", gap: "{part.titled-box.gap}" },
      fields: {
        inset: "{part.titled-box.fields.inset}",
        strip: "{part.titled-box.fields.strip}",
        gap: "{part.titled-box.fields.gap}",
      },
      compact: {
        inset: "{part.titled-box.compact.inset}",
        strip: "{part.titled-box.compact.strip}",
        gap: "{part.titled-box.compact.gap}",
      },
      list: {
        inset: "{part.titled-box.list.inset}",
        strip: "{part.titled-box.compact.strip}",
        gap: 0,
      },
    },
    outlines: {
      default: "{part.titled-box.outline}",
      emphasised: { var: "accent1" },
      muted: "{part.titled-box.outline}",
    },
    fieldOutline: { var: "text2" },
    strips: { default: "background2", emphasised: "accent1", muted: "background2" },
    inks: { default: "text", emphasised: "background", muted: "text2" },
    panel: {
      inset: "{part.titled-box.panel.inset}",
      gap: "{part.titled-box.panel.gap}",
      radius: "{part.titled-box.panel.radius}",
      weight: "{part.titled-box.panel.weight}",
    },
  },
  build: (
    { name, title, emphasis, size, spacing, treatment },
    { styles, radius, weight, spacing: spaces, outlines, fieldOutline, strips, inks, panel, ruled, insetFace },
    content,
  ) => {
    if (treatment === "inset")
      return {
        type: "frame",
        name,
        props: {
          fills: [{ kind: "solid", color: { var: insetFace.fill } }],
          strokes: emphasis === "emphasised" ? [{ kind: "solid", color: { var: insetFace.outline } }] : [],
          stroke: { weight: insetFace.weight, align: "inside", dash: "solid" },
        },
        children: content,
      }
    if (treatment === "ruled")
      return columnFrame(
        name,
        { sizing: { w: "fill", h: "hug" }, gap: ruled.gap, padding: { ...noPadding, t: ruled.inset } },
        content,
      )
    const { inset, strip, gap } = spaces[spacing]
    if (treatment === "panel")
      return panelLayer(
        { name, title, emphasis, density: "compact" },
        spacing === "list" ? { ...panel, inset, gap } : panel,
        content,
      )
    const titleInset = spacing === "list" ? spaces.compact.inset : inset
    const heading = textLayer(
      { name: `${name} title`, text: title, emphasis: "default" },
      { style: styles[size], bold: true, color: { var: inks[emphasis] }, alignV: "center" },
    )
    const written = heading.props?.text
    if (typeof written !== "object") throw new Error("titled-box: its title draws as text")
    const hasBody = content.length > 0
    return {
      type: "frame",
      name,
      props: {
        sizing: { w: "fill", h: "hug" },
        radius,
        strokes: [
          { kind: "solid", color: spacing === "fields" && emphasis === "default" ? fieldOutline : outlines[emphasis] },
        ],
        stroke: { weight, align: "inside", dash: "solid" },
        layout: { mode: "column", gap: 0, padding: noPadding, align: "top-left" },
      },
      children: [
        {
          ...heading,
          props: {
            ...heading.props,
            radius: hasBody ? [radius, radius, 0, 0] : radius,
            fills: [{ kind: "solid", color: { var: strips[emphasis] } }],
            text: {
              ...written,
              padding: { t: strip, r: titleInset, b: strip, l: titleInset },
            },
          },
        },
        columnFrame(
          `${name} content`,
          {
            sizing: { w: "fill", h: "hug" },
            gap,
            padding: { t: hasBody ? titleInset : 0, r: inset, b: hasBody ? inset : 0, l: inset },
          },
          content,
        ),
      ],
    }
  },
})
