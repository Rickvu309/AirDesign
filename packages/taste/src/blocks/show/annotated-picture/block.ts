import { advise, aspect, filled, keysOf, picture, spots, text, counts } from "../../../tree/index.js"
import { type LayoutFrame, columnFrame, gridFrame, originBox, plotFrame, rowFrame } from "../../../tree/index.js"
import { defineBlock } from "../../../families/kit/index.js"
import { pictureBox } from "../../../families/pictures/index.js"

const minimum = {
  regular: { w: "{sizing.annotatedPicture.minimum.regular.w}", h: "{sizing.annotatedPicture.minimum.regular.h}" },
  compact: { w: "{sizing.annotatedPicture.minimum.compact.w}", h: "{sizing.annotatedPicture.minimum.compact.h}" },
} as const
const unit = { kind: "linear", min: 0, max: 1 } as const
const rules = counts({ most: 6, listed: 12 })

export const annotatedPicture = defineBlock({
  name: "annotated-picture",
  evidence: ["Photos or screens of the real thing"],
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
      rules.listed,
      `${String(rules.most)} or fewer read best; split more features across annotated-picture blocks`,
    ),
    caption: text("Jezero Crater (NASA/JPL-Caltech/MSSS)"),
  },
  variants: [],
  build: ({ picture, aspect, title, notes, caption }, kit, form) => {
    if (notes.length > rules.most)
      advise(
        "notes",
        "block-count",
        `${String(notes.length)} notes are more than the ${String(rules.most)} one picture reads well with. Keep the features the point needs, or split them across annotated-picture blocks.`,
      )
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
    const pictureFrame: LayoutFrame = plotFrame(
      "Annotated photo",
      { cell: { row: 0, col: 0 }, box, sizing: { w: "fixed", h: "fixed" }, x: unit, y: unit },
      [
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
    )
    return gridFrame(
      "Annotated picture",
      {
        box: originBox("{layout.region.annotatedPicture.w}", "{layout.region.annotatedPicture.h}"),
        sizing: { w: "fixed", h: "fixed" },
        columns: ["hug", { fr: 1 }],
        rows: [{ fr: 1 }],
        gap: "{gap.section}",
      },
      [
        pictureFrame,
        columnFrame(
          "Key",
          { cell: { row: 0, col: 1 }, sizing: { w: "fill", h: "fill" }, gap: "{gap.related}", align: "center-left" },
          [
            kit.part("header", { name: "Title", text: title, size: "small" }),
            ...notes.map(({ text: words }, at): LayoutFrame => {
              const name = `Note: ${keys[at]!}`
              return rowFrame(name, { sizing: { w: "fill", h: "hug" }, gap: "{gap.related}", align: "center-left" }, [
                kit.part("marker-number", { name: `${name} marker`, number: at + 1 }),
                kit.part("note", { name: `${name} text`, text: words }),
              ])
            }),
            ...(caption === "" ? [] : [kit.part("caption", { name: "Photo credit", text: caption })]),
          ],
        ),
      ],
    )
  },
})
