import { choice, emphasis, emphases, filled, text } from "../block-props.js"
import { definePart } from "./define-part.js"
import { textLayer } from "./text-layer.js"

const flat = { t: 0, r: 0, b: 0, l: 0 } as const

export const titledBox = definePart({
  name: "titled-box",
  group: "container",
  tier: "simple",
  props: {
    name: text("Box"),
    title: filled("Financial impact"),
    emphasis,
    size: choice(["regular", "small", "caption"], "regular"),
    heading: choice(["title", "header"], "title"),
    spacing: choice(["regular", "compact", "fields"], "regular"),
  },
  variants: emphases,
  settings: {
    styles: { regular: "body", small: "body2", caption: "caption" },
    headerSizes: { regular: "small", small: "minor", caption: "smaller" },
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
    },
    outlines: {
      default: "{part.titled-box.outline}",
      emphasised: { var: "accent1" },
      muted: "{part.titled-box.outline}",
    },
    fieldOutline: { var: "text2" },
    strips: { default: "background2", emphasised: "accent1", muted: "background2" },
    inks: { default: "text", emphasised: "background", muted: "text2" },
  },
  build: (
    { name, title, emphasis, size, spacing, heading: titleKind },
    { styles, headerSizes, radius, weight, spacing: spaces, outlines, fieldOutline, strips, inks },
    content,
    kit,
  ) => {
    const { inset, strip, gap } = spaces[spacing]
    const words = { name: `${name} title`, text: title, emphasis: "default" } as const
    const heading =
      titleKind === "header"
        ? kit.part("header", {
            ...words,
            size: headerSizes[size],
            treatment: "title-strip",
            on: emphasis === "emphasised" ? "accent" : emphasis === "muted" ? "muted" : "page",
          })
        : textLayer(words, { style: styles[size], bold: true, color: { var: inks[emphasis] }, alignV: "center" })
    const written = heading.props?.text
    if (typeof written !== "object") throw new Error("titled-box: its title draws as text")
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
        layout: { mode: "column", gap: 0, padding: flat, align: "top-left" },
      },
      children: [
        {
          ...heading,
          props: {
            ...heading.props,
            radius: [radius, radius, 0, 0],
            fills: [{ kind: "solid", color: { var: strips[emphasis] } }],
            text: { ...written, padding: { t: strip, r: inset, b: strip, l: inset } },
          },
        },
        {
          type: "frame",
          name: `${name} content`,
          props: {
            sizing: { w: "fill", h: "hug" },
            layout: { mode: "column", gap, padding: { t: inset, r: inset, b: inset, l: inset }, align: "top-left" },
          },
          children: content,
        },
      ],
    }
  },
})
