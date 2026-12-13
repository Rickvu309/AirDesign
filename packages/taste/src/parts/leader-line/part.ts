import type { Color } from "@airdesign/doom"
import { emphases } from "../../tree/index.js"
import type { TemplateNode } from "../../tree/index.js"
import { definePart } from "../define-part.js"
import { leaderProps } from "../leader-props.js"

const layerNamed = (name: string) => name as never

export const leaderLine = definePart({
  name: "leader-line",
  group: "connector",
  tier: "simple",
  props: leaderProps,
  variants: emphases,
  settings: {
    photoInk: "{part.leader-line.photo.ink}",
    photoHalo: "{part.leader-line.photo.halo}",
    photoWeight: "{part.leader-line.photo.weight}",
    photoCap: "{part.leader-line.photo.cap}",
    haloCap: "{part.leader-line.photo.haloCap}",
    haloWeight: "{part.leader-line.photo.haloWeight}",
    arrowHaloWeight: "{part.leader-line.photo.arrowHaloWeight}",
    weight: "{part.leader-line.weight}",
    drawingHalo: "{part.leader-line.drawing.haloWeight}",
    colors: { default: "text2", emphasised: "accent1", muted: "text2" },
  },
  build: ({ name, from, to, fromSite, toSite, start, end, backing, emphasis }, settings) => {
    const line = (
      name: string,
      color: Color | `{${string}}`,
      weight: `{${string}}`,
      gap?: `{${string}}`,
    ): TemplateNode => ({
      type: "shape",
      name,
      props: {
        strokes: [{ kind: "solid", color }],
        stroke: { weight, align: "center", dash: "solid" },
        geometry: {
          kind: "line",
          start: { node: layerNamed(from), site: fromSite },
          end: { node: layerNamed(to), site: toSite },
          route: "straight",
          ...(gap === undefined ? {} : { gap }),
          arrows: [
            start === "dot" ? "circle" : start === "arrow" ? "triangle" : "none",
            end === "arrow" ? "triangle" : "none",
          ],
        },
      },
    })
    if (backing === "none") return line(name, { var: settings.colors[emphasis] }, settings.weight)
    const drawing = backing === "drawing"
    return {
      type: "frame",
      name: `${name} with halo`,
      props: { absolute: true },
      children: [
        line(
          `${name} halo`,
          drawing ? { var: "background" } : settings.photoHalo,
          drawing ? settings.drawingHalo : end === "arrow" ? settings.arrowHaloWeight : settings.haloWeight,
          drawing || end === "arrow" ? undefined : settings.haloCap,
        ),
        drawing
          ? line(name, { var: settings.colors[emphasis] }, settings.weight)
          : line(name, settings.photoInk, settings.photoWeight, end === "arrow" ? undefined : settings.photoCap),
      ],
    }
  },
})
