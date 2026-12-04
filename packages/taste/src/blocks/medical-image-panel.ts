import { isRefusal, propOf, props, readNodeId, type Resolved } from "@airdesign/doom"

import { aspect, BlockPropertyError, choice, filled, keysOf, picture, records, text, counts } from "../block-props.js"
import { drawBlock, type LayoutFrame, type Place } from "../block-tree.js"
import type { Kit } from "../parts/define-part.js"
import { defineBlock } from "./define-block.js"
import { pictureBox } from "./picture-box.js"

const flat = { t: 0, r: 0, b: 0, l: 0 } as const
const unit = { kind: "linear", min: 0, max: 1 } as const
const point = { x: 0, y: 0, w: 0, h: 0, rotation: 0, flipH: false, flipV: false } as const
const letters = "abcd"
const rules = counts({ fewest: 2, standard: 3, arrowCoordinates: 4, arrowsPerView: 4 })
const viewLimits = {
  pair: { w: "{layout.region.medicalImagePanel.pair.view.w}", h: "{layout.region.medicalImagePanel.pair.view.h}" },
  three: { w: "{layout.region.medicalImagePanel.three.view.w}", h: "{layout.region.medicalImagePanel.three.view.h}" },
  four: { w: "{layout.region.medicalImagePanel.four.view.w}", h: "{layout.region.medicalImagePanel.four.view.h}" },
} as const
const split = "Split the views across two slides and repeat the finding in each caption."
const sample = [
  {
    modality: "Computed tomography",
    plane: "Left oblique",
    sequence: "Three-dimensional bone rendering",
    side: "L",
  },
  {
    modality: "Computed tomography",
    plane: "Axial",
    sequence: "1 mm slice thickness, bone window",
    side: "R",
  },
]
const viewProperty = records(
  {
    picture: picture(),
    clearance: choice(["", "cleared"], ""),
    modality: text(""),
    plane: text(""),
    sequence: text(""),
    detail: text(""),
    side: choice(["", "R", "L"], ""),
    arrow: text(
      "",
      "one arrow per line, each with four comma-separated fractions for tail x, tail y, tip x and tip y from the top left",
    ),
    mark: text("", "the finding the arrows point to"),
    barLength: text("", "physical bar length in millimetres"),
    pixelSpacing: text("", "horizontal millimetres per source pixel after any resampling"),
    sourceWidth: text("", "width in source pixels of the cropped image"),
  },
  sample,
  { min: 0, max: letters.length },
)

function calibrationOf(
  { barLength = "", pixelSpacing = "", sourceWidth = "" }: Readonly<Record<string, string>>,
  image: string,
  letter: string,
  displayedWidth: number,
) {
  const values = [barLength, pixelSpacing, sourceWidth]
  if (values.every((value) => value.trim() === "")) return
  const length = Number(barLength)
  const spacing = Number(pixelSpacing)
  const pixels = Number(sourceWidth)
  if (
    image === "" ||
    values.some((value) => !/^\d+(?:\.\d+)?$/.test(value.trim())) ||
    ![length, spacing, pixels].every((value) => Number.isFinite(value) && value > 0) ||
    !Number.isSafeInteger(pixels)
  ) {
    throw new BlockPropertyError(
      "views",
      `Give view ${letter} a picture and positive bar length, pixel spacing and cropped source width to draw its scale.`,
    )
  }
  const imageScale = displayedWidth / pixels
  if ((length / spacing) * imageScale > displayedWidth) {
    throw new BlockPropertyError("views", `Give view ${letter} a shorter scale bar length that fits beside its label.`)
  }
  return { length, pixelSize: spacing, imageScale }
}

function scaleBar(
  name: string,
  { length, pixelSize, imageScale }: NonNullable<ReturnType<typeof calibrationOf>>,
  plot: NonNullable<Place["plot"]>,
) {
  const ink = "{part.scale-bar.ink}"
  const halo = "{part.scale-bar.halo}"
  const weight = "{part.scale-bar.weight}"
  const outline = "{part.scale-bar.outline}"
  const labelInset = "{part.scale-bar.labelInset}"

  const width = (length / pixelSize) * imageScale
  const box = { x: 0, y: 0, w: width, h: 0, rotation: 0, flipH: false, flipV: false }
  if (!Number.isFinite(width) || width <= 0 || isRefusal(props.box.read(box)))
    throw new BlockPropertyError("length", "scale-bar: choose a length that fits at the given image calibration")

  const chars = `${String(length)} mm`
  return drawBlock({
    type: "frame",
    name,
    props: {
      sizing: { w: "hug", h: "hug" },
      plot,
      layout: {
        mode: "row",
        gap: "{part.scale-bar.gap}",
        padding: { t: 0, r: 0, b: 0, l: outline },
        align: "center-left",
      },
    },
    children: [
      {
        type: "shape",
        name: "Bar",
        props: {
          geometry: { kind: "rect" },
          sizing: { w: "fixed", h: "fixed" },
          box: { ...box, h: weight },
          fills: [{ kind: "solid", color: ink }],
          strokes: [{ kind: "solid", color: halo }],
          stroke: { weight: outline, align: "outside", dash: "solid" },
        },
      },
      {
        type: "shape",
        name: "Length",
        props: {
          geometry: { kind: "rect" },
          sizing: { w: "hug", h: "hug" },
          fills: [{ kind: "solid", color: halo }],
          text: {
            chars,
            spans: [{ end: chars.length, size: "{part.scale-bar.labelSize}", color: ink }],
            paras: [{}],
            style: "label",
            resize: "widthAndHeight",
            alignV: "center",
            wrap: "none",
            padding: { t: 0, r: labelInset, b: 0, l: labelInset },
          },
        },
      },
    ],
  })
}

type Point = { readonly x: number; readonly y: number }
type Arrow = readonly [Point, Point]

function arrowsOf(raw: string, letter: string, inset: number): readonly Arrow[] {
  const lines = raw
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
  if (lines.length > rules.arrowsPerView)
    throw new BlockPropertyError(
      "views",
      `Give view ${letter} up to four arrows and describe the other landmarks in the caption.`,
    )
  return lines.map((line) => {
    const coords = line.split(",").map((item) => (item.trim() === "" ? NaN : Number(item)))
    const [x, y, tipX, tipY] = coords
    if (
      coords.length !== rules.arrowCoordinates ||
      x === undefined ||
      y === undefined ||
      tipX === undefined ||
      tipY === undefined ||
      coords.some((at) => !Number.isFinite(at) || at < inset || at > 1 - inset) ||
      (x === tipX && y === tipY)
    )
      throw new BlockPropertyError(
        "views",
        `Give each arrow in view ${letter} four comma-separated fractions inside the image. The tail and tip must differ.`,
      )
    return [
      { x, y },
      { x: tipX, y: tipY },
    ]
  })
}

function scaleSpot(
  box: { readonly w: number; readonly h: number },
  calibration: NonNullable<ReturnType<typeof calibrationOf>>,
  arrows: readonly Arrow[],
  side: string,
  letter: string,
  inset: number,
  kit: Kit,
) {
  const labelRoom = kit.number("{layout.region.medicalImagePanel.scaleLabelRoom}")
  const scaleHeight = kit.number("{layout.region.medicalImagePanel.scaleHeight}")
  const width = (calibration.length / calibration.pixelSize) * calibration.imageScale + labelRoom
  const { w, h } = box
  const left = inset
  const right = 1 - left
  const corners = [
    { x: left, y: right, align: "top-left", left: true, top: true },
    { x: right, y: right, align: "top-right", left: false, top: true },
    ...(side === "R" ? [] : [{ x: left, y: left, align: "bottom-left", left: true, top: false } as const]),
    ...(side === "L" ? [] : [{ x: right, y: left, align: "bottom-right", left: false, top: false } as const]),
  ] as const
  const best = corners
    .map((corner) => {
      const x = (corner.left ? left : right) * w - (corner.left ? 0 : width)
      const y = (corner.top ? left : right) * h - (corner.top ? 0 : scaleHeight)
      const distance = Math.min(
        ...arrows.map(([start, end]) => {
          const left = Math.min(start.x, end.x) * w
          const right = Math.max(start.x, end.x) * w
          const top = Math.min(start.y, end.y) * h
          const bottom = Math.max(start.y, end.y) * h
          return Math.hypot(Math.max(left - x - width, x - right, 0), Math.max(top - y - scaleHeight, y - bottom, 0))
        }),
      )
      return { corner, distance }
    })
    .sort((one, other) => other.distance - one.distance)[0]!
  if (best.distance === 0)
    throw new BlockPropertyError("views", `Give view ${letter} a shorter scale bar or move an arrow to leave it clear.`)
  const { x, y, align } = best.corner
  return { x, y, align }
}

export const medicalImagePanel = defineBlock({
  name: "medical-image-panel",
  need: "show",
  purpose: "Compare clinical images of one finding with lettered views and a shared caption.",
  guidance:
    "Give two to four comparable views on 16:9 or up to three on 4:3. Crop the views to the same aspect ratio and keep the relevant anatomy. Remove patient identifiers, institution names and vendor logos before uploading. Give clearance as cleared after checking de-identification and reuse rights. State the finding first, then give each view's modality, plane, and sequence or contrast phase where applicable. Name what the arrows point to in mark. Add R or L when the side matters. Supply calibrated horizontal pixel spacing, the cropped source width and a bar length in millimetres to draw a scale bar. Give the measured size in the caption when calibration is unavailable, or state that the scale is unavailable. Set sizeMatters to yes if the reader must judge size. Use annotated-picture for one view.",
  layout: "grid",
  minimum: ({ views }) => ({
    h: "{sizing.medicalImagePanel.minimum.h}",
    w:
      views.length > rules.standard
        ? "{sizing.medicalImagePanel.minimum.wide.w}"
        : views.length === rules.standard
          ? "{sizing.medicalImagePanel.minimum.three.w}"
          : "{sizing.medicalImagePanel.minimum.w}",
  }),
  props: {
    title: filled("Three landmarks define the Frankfurt plane"),
    finding: filled("The lower left orbital rim and both upper ear canal edges define the Frankfurt plane."),
    aspect: aspect(83 / 50),
    views: { ...viewProperty, type: `${viewProperty.type}. ${split}` },
    sizeMatters: choice(["no", "yes"], "no"),
    size: text("", "a size from the source to include in the caption"),
    credit: text("Adapted from Shyu et al. (2015), figure 1 · CC BY 4.0"),
  },
  variants: [],
  advice: split,
  fit: ({ drawn, doom }) => {
    const nameOf = (node: Resolved) => {
      const id = readNodeId(node.id)
      return id === undefined ? undefined : propOf(doom.nodes.get(id), "name")
    }
    const views = drawn.children.find((node) => nameOf(node) === "Clinical views")
    for (const [at, view] of (views?.children ?? []).entries()) {
      const image = view.children.find((node) => nameOf(node)?.endsWith(" image"))
      const scale = image?.children.find((node) => nameOf(node)?.endsWith(" scale"))
      if (
        image !== undefined &&
        scale !== undefined &&
        (scale.box.x < 0 || scale.box.x + scale.box.w > image.box.w || scale.box.y + scale.box.h > image.box.h)
      ) {
        throw new BlockPropertyError(
          "views",
          `Give view ${letters.charAt(at)} a shorter scale bar so its length label fits on the image.`,
        )
      }
    }
  },
  bodyWidthAdvice: { field: "views", note: `4:3 holds up to three views. ${split}` },
  build: ({ title, finding, aspect, views, sizeMatters, size, credit }, kit) => {
    if (views.length < rules.fewest)
      throw new BlockPropertyError("views", "Give at least two comparable views. Use annotated-picture for one view.")
    const limit =
      views.length === rules.fewest
        ? viewLimits.pair
        : views.length === rules.standard
          ? viewLimits.three
          : viewLimits.four
    const box = pictureBox(aspect, { w: kit.number(limit.w), h: kit.number(limit.h) })
    const inset = kit.number("{layout.region.medicalImagePanel.annotationInset}")
    const keys = keysOf(
      views.map(
        ({ picture, modality, plane, sequence }) => picture || [modality, plane, sequence].filter(Boolean).join(" "),
      ),
    )
    const entries = views.map((entry, at) => {
      const letter = letters.charAt(at)
      const {
        picture: image = "",
        clearance,
        modality = "",
        plane = "",
        sequence = "",
        detail = "",
        side = "",
        arrow = "",
        mark: explanation = "",
      } = entry
      if (modality.trim() === "" || plane.trim() === "")
        throw new BlockPropertyError(
          "views",
          `Give the modality and plane for view ${letter}, with its sequence or contrast phase when applicable.`,
        )
      if (image !== "" && clearance !== "cleared")
        throw new BlockPropertyError(
          "views",
          `Remove patient, institution and vendor identifiers from view ${letter} and confirm permission to reuse it before marking its clearance as cleared.`,
        )
      const arrows = arrowsOf(arrow, letter, inset)
      const mark = explanation.trim()
      if (arrows.length > 0 && mark === "")
        throw new BlockPropertyError("views", `Say what the arrow in view ${letter} points to.`)
      const calibration = calibrationOf(entry, image, letter, box.w)
      if (sizeMatters === "yes" && calibration === undefined)
        throw new BlockPropertyError(
          "views",
          `Give calibrated pixel spacing for view ${letter} when physical size is the finding.`,
        )
      return { letter, image, side, arrows, mark, modality, plane, sequence, detail, calibration, key: keys[at]! }
    })

    const row: LayoutFrame = {
      type: "frame",
      name: "Clinical views",
      props: {
        sizing: { w: "hug", h: "hug" },
        layout: { mode: "row", gap: "{space.300}", padding: flat, align: "top-left" },
      },
      children: entries.map(({ letter, image, side, arrows, calibration, key }) => {
        const name = `View: ${key}`
        const marks =
          image === ""
            ? []
            : arrows.flatMap((points, at) => {
                const arrow = `${name} ${String(at + 1)} arrow`
                const anchors = points.map(({ x, y }, end): LayoutFrame => ({
                  type: "frame",
                  name: `${arrow} ${end === 0 ? "tail" : "tip"}`,
                  props: { box: point, sizing: { w: "fixed", h: "fixed" }, plot: { x, y: 1 - y } },
                  children: [],
                }))
                return [
                  ...anchors,
                  kit.part("callout", {
                    name: arrow,
                    treatment: "anchored",
                    from: `${arrow} tail`,
                    to: `${arrow} tip`,
                    end: "arrow",
                    backing: "photo",
                  }),
                ]
              })
        return {
          type: "frame",
          name,
          props: {
            sizing: { w: "hug", h: "hug" },
            layout: { mode: "column", gap: "{space.100}", padding: flat, align: "top-left" },
          },
          children: [
            kit.part("marker-number", { name: `${name} letter`, letter, size: "large" }),
            {
              type: "frame",
              name: `${name} image`,
              props: {
                box,
                sizing: { w: "fixed", h: "fixed" },
                layout: { mode: "plot", x: unit, y: unit, padding: flat },
              },
              children: [
                kit.part(
                  "picture-mask",
                  { name: `${name} picture`, picture: image, fit: "fit" },
                  {
                    box,
                    absolute: true,
                    sizing: { w: "fixed", h: "fixed" },
                  },
                ),
                ...(side === ""
                  ? []
                  : [
                      kit.part(
                        "marker-number",
                        { name: `${name} side`, letter: side },
                        {
                          plot:
                            side === "R" ? { x: 0, y: 0, align: "bottom-left" } : { x: 1, y: 0, align: "bottom-right" },
                        },
                      ),
                    ]),
                ...marks,
                ...(calibration === undefined
                  ? []
                  : [
                      scaleBar(
                        `${name} scale`,
                        calibration,
                        scaleSpot(box, calibration, arrows, side, letter, inset, kit),
                      ),
                    ]),
              ],
            },
          ],
        }
      }),
    }
    const [first] = entries
    const sameModality = first !== undefined && entries.every(({ modality }) => modality === first.modality)
    const samePlane = first !== undefined && entries.every(({ plane }) => plane === first.plane)
    const sharedView = [sameModality ? first.modality.trim() : "", samePlane ? first.plane.trim() : ""].filter(Boolean)
    const sharedDetails = sharedView.length === 0 ? "" : `All views · ${sharedView.join(" · ")}`
    const commonMark = first?.mark && entries.every(({ mark }) => mark === first.mark) ? first.mark : ""
    const captionFinding = commonMark === "" ? finding : `${finding} Arrows point to ${commonMark}.`
    const scaleNote =
      size.trim() || (entries.some(({ calibration }) => calibration === undefined) ? "Physical scale unavailable." : "")
    const credits = [scaleNote, credit.trim()].filter(Boolean).join(" ")
    const captions = entries.map(({ letter, plane, modality, sequence, detail, mark, key }) => {
      const view = [samePlane ? "" : plane, sameModality ? "" : modality, sequence]
        .map((words) => words.trim())
        .filter(Boolean)
        .join(" · ")
      const marks = mark === "" || commonMark !== "" ? "" : ` Arrows point to ${mark}.`
      return kit.part("caption", {
        name: `Caption: ${key}`,
        size: "compact",
        text: `**${letter}**  ${view}.${marks} ${detail.trim()}`.trim(),
      })
    })
    const caption: LayoutFrame = {
      type: "frame",
      name: "Caption",
      props: {
        sizing: { w: "fill", h: "hug" },
        layout: { mode: "column", gap: 0, padding: flat, align: "top-left" },
      },
      children: [
        kit.part("caption", { name: "Finding", text: captionFinding, size: "compact" }),
        ...(sharedDetails === ""
          ? []
          : [kit.part("caption", { name: "Shared view details", text: sharedDetails, size: "compact" })]),
        ...captions,
      ],
    }
    return {
      type: "frame",
      name: "Medical image panel",
      props: {
        box: {
          x: 0,
          y: 0,
          w:
            views.length === rules.fewest
              ? "{layout.region.medicalImagePanel.pair.w}"
              : "{layout.region.medicalImagePanel.w}",
          h: "{layout.region.medicalImagePanel.h}",
          rotation: 0,
          flipH: false,
          flipV: false,
        },
        sizing: { w: "fixed", h: "fixed" },
        layout: { mode: "column", gap: "{space.100}", padding: flat, align: "top-left" },
      },
      children: [
        kit.part("header", { name: "Title", text: title, size: "small" }),
        row,
        caption,
        ...(credits === "" ? [] : [kit.part("caption", { name: "Credit", text: credits, size: "compact" })]),
      ],
    }
  },
})
