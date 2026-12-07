import type { Place } from "../../block-tree.js"
import type { Kit } from "../../parts/define-part.js"
import { sampleOf } from "../samples.js"
import type { PartSample, SampleNode } from "./sample.js"

const box = (w: number, h: number) => ({ x: 0, y: 0, w, h, rotation: 0, flipH: false, flipV: false })
const fixed = { w: "fixed", h: "fixed" } as const
const sides = (t: number, r = t, b = t, l = r) => ({ t, r, b, l })

const widths = [364, 464, 552]
const photoHeight = 416

function mask(kit: Kit, name: string, picture: unknown, width: number, children?: readonly SampleNode[]): SampleNode {
  return kit.part("picture-mask", { name, picture, treatment: "backdrop", fit: "fill" }, {
    box: box(width, photoHeight),
    sizing: fixed,
    clip: true,
    ...(children
      ? {
          layout: { mode: "column", gap: 0, padding: sides(0, 0, 28), align: "bottom-center" },
          children,
        }
      : {}),
  } as Place)
}

function caption(kit: Kit): readonly SampleNode[] {
  return [
    kit.part(
      "card",
      { name: "Caption" },
      {
        box: box(324, 0),
        sizing: { w: "fixed", h: "hug" },
        layout: { mode: "column", gap: 6, padding: sides(14, 18), align: "top-left" },
        children: [
          kit.part("kicker", { name: "Kicker", text: "Hamburg terminal visit", emphasis: "emphasised" }),
          kit.part("header", {
            name: "Headline",
            text: "Altenwerder works through the night",
            size: "smaller",
          }),
        ],
      },
    ),
  ]
}

export function pictureMaskSpecimens(kit: Kit): readonly PartSample[] {
  const carrier = sampleOf("number-with-picture")["picture"]
  const harbour = sampleOf("hero-picture")["picture"]
  return [
    ...widths.map((width, column) => ({
      column,
      props: { emphasis: "default" },
      node: mask(kit, "Carrier", carrier, width),
    })),
    ...widths.map((width, column) => ({
      column,
      hard: "Long text",
      props: { emphasis: "default" },
      node: mask(kit, "Harbour", harbour, width, caption(kit)),
    })),
  ]
}
