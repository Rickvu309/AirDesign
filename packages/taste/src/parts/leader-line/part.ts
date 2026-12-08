import type { Color } from "@airdesign/doom"

import { choice, emphasis, emphases, text } from "../../block-props.js"
import type { TemplateNode } from "../../block-tree.js"
import { definePart } from "../define-part.js"

const sites = choice(["t", "r", "b", "l", "c"], "c")
const layerNamed = (name: string) => name as never

export const leaderProps = {
  name: text("Leader"),
  from: text(""),
  to: text(""),
  fromSite: sites,
  toSite: sites,
  start: choice(["none", "dot"], "none"),
  end: choice(["none", "arrow"], "none"),
  backing: choice(["none", "photo"], "none"),
  emphasis,
}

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
          arrows: [start === "dot" ? "circle" : "none", end === "arrow" ? "triangle" : "none"],
        },
      },
    })
    if (backing === "none") return line(name, { var: settings.colors[emphasis] }, settings.weight)
    return {
      type: "frame",
      name: `${name} with halo`,
      props: { absolute: true },
      children: [
        line(
          `${name} halo`,
          settings.photoHalo,
          end === "arrow" ? settings.arrowHaloWeight : settings.haloWeight,
          end === "arrow" ? undefined : settings.haloCap,
        ),
        line(name, settings.photoInk, settings.photoWeight, end === "arrow" ? undefined : settings.photoCap),
      ],
    }
  },
})
