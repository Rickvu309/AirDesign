import { emphasis, emphases, text } from "../block-props.js"
import type { TemplateNode } from "../block-tree.js"
import { definePart } from "./define-part.js"
import { textLayer } from "./text-layer.js"

export const mapPin = definePart({
  name: "map-pin",
  group: "annotation",
  tier: "simple",
  props: { name: text("Map pin"), label: text("Leeds", "the place name or key, or empty for the pin alone"), emphasis },
  variants: emphases,
  settings: {
    path: "M.5 1C.37 .83 0 .55 0 .37C0 .16 .22 0 .5 0C.78 0 1 .16 1 .37C1 .55 .63 .83 .5 1Z",
    width: "{part.map-pin.width}",
    height: "{part.map-pin.height}",
    gap: "{part.map-pin.gap}",
    inset: "{part.map-pin.inset}",
    radius: "{part.map-pin.radius}",
    rim: "{part.map-pin.rim}",
    plate: "{part.map-pin.plate}",
    ink: "{part.map-pin.ink}",
    mark: "{part.map-pin.mark}",
    quiet: "{part.map-pin.quiet}",
  },
  build: ({ name, label, emphasis }, settings) => {
    const marker: TemplateNode = {
      type: "shape",
      name: `${name} marker`,
      props: {
        geometry: { kind: "path", d: settings.path },
        box: { x: 0, y: 0, w: settings.width, h: settings.height, rotation: 0, flipH: false, flipV: false },
        sizing: { w: "fixed", h: "fixed" },
        fills: [{ kind: "solid", color: emphasis === "muted" ? settings.quiet : settings.mark }],
        strokes: [{ kind: "solid", color: settings.plate }],
        stroke: { weight: settings.rim, align: "inside", dash: "solid" },
      },
    }
    const words = textLayer(
      { name: `${name} label`, text: label, emphasis: "default", align: "center" },
      { style: "label", hug: true, color: settings.ink, inset: settings.inset, bold: emphasis === "emphasised" },
    )
    const plate: TemplateNode = {
      ...words,
      props: {
        ...words.props,
        radius: settings.radius,
        fills: [{ kind: "solid", color: settings.plate }],
      },
    }
    return {
      type: "frame",
      name,
      props: {
        sizing: { w: "hug", h: "hug" },
        plot: { align: "bottom-center" },
        layout: { mode: "column", align: "top-center", gap: settings.gap, padding: { t: 0, r: 0, b: 0, l: 0 } },
      },
      children: label.trim() === "" ? [marker] : [plate, marker],
    }
  },
})
