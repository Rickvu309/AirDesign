import { aspect, filled, keysOf, picture, spots, text, counts } from "../block-props.js"
import type { LayoutFrame } from "../block-tree.js"
import { defineBlock } from "./define-block.js"
import { pictureBox } from "./picture-box.js"

const minimum = {
  regular: { w: "{sizing.annotatedPicture.minimum.regular.w}", h: "{sizing.annotatedPicture.minimum.regular.h}" },
  compact: { w: "{sizing.annotatedPicture.minimum.compact.w}", h: "{sizing.annotatedPicture.minimum.compact.h}" },
} as const

const flat = { t: 0, r: 0, b: 0, l: 0 } as const
const unit = { kind: "linear", min: 0, max: 1 } as const
const rules = counts({ notes: 6 })

export const annotatedPicture = defineBlock({
  name: "annotated-picture",
  need: "show",
  purpose: "Point to features in one picture and explain them in a numbered key.",
  guidance:
    "Use a sharp picture cropped to the features you discuss. Give its width divided by its height as aspect. Set each note's x and y from 0 to 1 across and down the picture at the edge of the feature, on the side the leader approaches. Keep each note to a short phrase and put unverified details in the caption without a marker. For more than six notes, split the features across annotated-picture blocks.",
  layout: "grid",
  forms: ["regular", "compact"],
  minimum,
  props: {
    picture: picture(),
    aspect: aspect(4 / 3),
    title: filled("Perseverance at Three Forks"),
    notes: spots(
      [
        { text: "Mast camera", x: 0.543, y: 0.196 },
        { text: "Atsah sample tube", x: 0.407, y: 0.86 },
      ],
      rules.notes,
      "split more features across annotated-picture blocks",
    ),
    caption: text("Jezero Crater · NASA/JPL-Caltech/MSSS"),
  },
  variants: [],
  build: ({ picture, aspect, title, notes, caption }, kit, form) => {
    const box = pictureBox(aspect, {
      w: kit.number(
        form === "compact"
          ? "{layout.region.annotatedPicture.photo.compact.w}"
          : "{layout.region.annotatedPicture.photo.regular.w}",
      ),
      h: kit.number(minimum[form].h),
    })
    const reach = kit.number("{layout.region.annotatedPicture.markerReach}")
    const keys = keysOf(notes.map(({ text }) => text))
    const pictureFrame: LayoutFrame = {
      type: "frame",
      name: "Annotated photo",
      props: {
        cell: { row: 0, col: 0 },
        box,
        sizing: { w: "fixed", h: "fixed" },
        layout: { mode: "plot", x: unit, y: unit, padding: flat },
      },
      children: [
        kit.part(
          "picture-mask",
          { name: "Photo", picture },
          { box, absolute: true, sizing: { w: "fixed", h: "fixed" } },
        ),
        ...notes.flatMap(({ x, y }, at) => {
          const number = at + 1
          const feature = `Feature: ${keys[at]!}`
          const target = `${feature} target`
          const marker = `${feature} marker`
          const point = { x, y: 1 - y }
          return [
            {
              type: "frame",
              name: target,
              props: {
                box: { ...box, x: x * box.w, y: y * box.h, w: 0, h: 0 },
                absolute: true,
                sizing: { w: "fixed", h: "fixed" },
              },
              children: [],
            } satisfies LayoutFrame,
            kit.part(
              "marker-number",
              { name: marker, number },
              {
                plot: { ...point, x: x + (x < 1 / 2 ? reach : -reach) },
              },
            ),
            kit.part("callout", {
              name: `${feature} leader`,
              treatment: "anchored",
              from: target,
              to: marker,
              toSite: x < 1 / 2 ? "l" : "r",
              backing: "photo",
            }),
          ]
        }),
      ],
    }
    return {
      type: "frame",
      name: "Annotated picture",
      props: {
        box: {
          x: 0,
          y: 0,
          w: "{layout.region.annotatedPicture.w}",
          h: "{layout.region.annotatedPicture.h}",
          rotation: 0,
          flipH: false,
          flipV: false,
        },
        sizing: { w: "fixed", h: "fixed" },
        layout: {
          mode: "grid",
          columns: ["hug", { fr: 1 }],
          rows: [{ fr: 1 }],
          gap: "{gap.section}",
          padding: flat,
        },
      },
      children: [
        pictureFrame,
        {
          type: "frame",
          name: "Key",
          props: {
            cell: { row: 0, col: 1 },
            sizing: { w: "fill", h: "fill" },
            layout: { mode: "column", gap: "{gap.related}", padding: flat, align: "center-left" },
          },
          children: [
            kit.part("header", { name: "Title", text: title, size: "small" }),
            ...notes.map(({ text: words }, at): LayoutFrame => {
              const name = `Note: ${keys[at]!}`
              return {
                type: "frame",
                name,
                props: {
                  sizing: { w: "fill", h: "hug" },
                  layout: { mode: "row", gap: "{gap.related}", padding: flat, align: "center-left" },
                },
                children: [
                  kit.part("marker-number", { name: `${name} marker`, number: at + 1 }),
                  kit.part("note", { name: `${name} text`, text: words }),
                ],
              }
            }),
            ...(caption === "" ? [] : [kit.part("caption", { name: "Photo credit", text: caption })]),
          ],
        },
      ],
    }
  },
})
