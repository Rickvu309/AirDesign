import { originBox } from "../../block-tree.js"
import type { Kit } from "../../parts/define-part.js"
import { sampleOf } from "../samples.js"
import type { PartSample } from "./sample.js"

const emphases = ["default", "emphasised", "muted"]
const fixed = { w: "fixed", h: "fixed" } as const

export function axisBreakSamples(kit: Kit): readonly PartSample[] {
  return ["horizontal", "vertical"].flatMap((orientation, column) =>
    emphases.map((emphasis) => {
      const props = { orientation, emphasis }
      return { props, column, node: kit.part("axis-break", props) }
    }),
  )
}

export function backdropSamples(kit: Kit): readonly PartSample[] {
  const picture = sampleOf("hero-picture")["picture"]
  return emphases.map((emphasis) => {
    const props = { name: "Backdrop", picture, emphasis }
    const node = kit.part("backdrop", props, {
      box: originBox(560, 320),
      sizing: fixed,
      clip: true,
      layout: { mode: "column", gap: 0, padding: { t: 24, r: 24, b: 24, l: 24 }, align: "bottom-left" },
      children: [kit.part("header", { name: "Headline", text: "Altenwerder works through the night", size: "small" })],
    })
    return { props, node }
  })
}

export function growthArrowSamples(kit: Kit): readonly PartSample[] {
  const end = (name: string, text: string, x: number) =>
    kit.part(
      "big-number",
      { name, text, size: "small", align: "center" },
      { absolute: true, box: { ...originBox(120, 56), x, y: 0 }, sizing: fixed },
    )
  return emphases.map((emphasis) => {
    const props = { from: "FY24", to: "FY26", label: "+35%", emphasis }
    return {
      props,
      node: {
        type: "frame",
        name: "Growth between two years",
        props: { box: originBox(480, 56), sizing: fixed },
        children: [end("FY24", "$4.2M", 0), end("FY26", "$5.7M", 360), kit.part("growth-arrow", props)],
      },
    }
  })
}
