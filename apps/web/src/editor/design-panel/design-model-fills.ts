import { fillCopy } from "@/copy/fill-copy"
import { pictureCopy } from "@/copy/picture-copy"
import { choiceDesc, type Desc } from "@/design/control-desc"
import type { PanelControl, PanelSection } from "@/design/panel"
import type { PanelKind } from "@/design/panel-order"
import { arrange } from "@/design/panel-arrangement"
import { doomControl } from "./design-controls"
import { shownFill, wholeFraction } from "./design-values"
import type { ModelInput } from "./design-model"
import { type Color, lineIcon, propOf } from "@airdesign/doom"

const imageFits = ["fill", "fit", "crop"]

const mark: Desc = { kind: "mark" }
const colorDesc: Desc = { kind: "color" }

const center: Desc = {
  kind: "number",
  unit: "fraction",
  min: -10 * wholeFraction,
  max: 10 * wholeFraction,
  seed: wholeFraction / 2,
}
const across: Desc = { kind: "number", unit: "fraction", min: 1_000, max: 200 * wholeFraction, seed: wholeFraction }

const gradientDesc: Desc = {
  kind: "record",
  fields: {
    stops: {
      kind: "list",
      item: {
        kind: "record",
        fields: {
          pos: { kind: "number", unit: "fraction", min: 0, max: wholeFraction },
          color: colorDesc,
          opacity: { kind: "number", unit: "fraction", min: 0, max: wholeFraction, seed: wholeFraction },
        },
      },
      min: 2,
      max: 10,
    },
    shade: {
      kind: "union",
      cases: {
        linear: { kind: "record", fields: { angle: { kind: "number", unit: "angle", min: 0, max: 21_599_999 } } },
        path: { kind: "record", fields: { centerX: center, centerY: center, width: across, height: across } },
      },
      plain: null,
    },
  },
}

const packPaintDesc: Desc = { kind: "union", cases: { original: mark, color: colorDesc }, plain: null }

export const paintDesc: Desc = {
  kind: "union",
  cases: { none: mark, solid: colorDesc, gradient: gradientDesc, image: mark },
  plain: "solid",
}

const imageControl = (field: string, label: string, desc: Desc, value: unknown) =>
  doomControl({ trait: "image", field }, label, desc, { value })

function modeList(fit: string): PanelControl {
  const mode = imageControl("mode", pictureCopy.mode, choiceDesc(imageFits), fit)
  return { ...mode, look: { ...mode.look, name: { show: "above" }, form: "list" } }
}

function recolorField(recolor: Color | undefined): PanelControl {
  const field = doomControl(
    { trait: "image", field: "recolor" },
    pictureCopy.recolor,
    colorDesc,
    { value: recolor },
    {
      reset: pictureCopy.removeRecolor,
    },
  )
  return { ...field, look: { ...field.look, name: { show: "above" } } }
}

export function fillSections(input: ModelInput, kind: PanelKind): PanelSection[] {
  const node = input.view.nodes.get(input.id)
  if (kind === "connector" || kind === "group" || node === undefined) return []
  const geometry = propOf(node, "geometry")
  if (geometry?.kind === "icon") {
    const strokes = propOf(node, "strokes") ?? []
    const top = strokes.findLast((paint) => paint.visible !== false)
    const held = top?.kind === "solid" ? top.color : undefined
    const color = lineIcon(geometry.name)
      ? imageControl("color", pictureCopy.color, colorDesc, held)
      : imageControl(
          "color",
          pictureCopy.color,
          packPaintDesc,
          held === undefined ? { original: true } : { color: held },
        )
    return [{ trait: "pictureFill", label: pictureCopy.color, strips: [[color]] }]
  }
  const fills = propOf(node, "fills")
  const held = shownFill(fills)
  const image = fills?.findLast((paint) => paint.kind === "image" && paint.visible !== false)
  const paint = doomControl({ trait: "fills", field: "paint" }, fillCopy.value, paintDesc, { value: held })
  const placement =
    image?.kind === "image"
      ? [[modeList(image.fit)], ...(input.pictureAlpha === false ? [] : [[recolorField(image.recolor)]])]
      : []
  const fillsSection: PanelSection = {
    trait: "fills",
    label: fillCopy.section,
    strips: [...arrange("fills", [paint]), ...placement],
  }
  if (kind !== "picture") return [fillsSection]
  return [fillsSection, { trait: "pictureFill", label: fillCopy.section, strips: placement }]
}
