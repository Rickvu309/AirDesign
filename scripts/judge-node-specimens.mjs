import { textCases } from "./judge-part-specimens.mjs"

const sizes = [
  { size: "detail", w: 224 },
  { size: "small", w: 264 },
  { size: "regular", w: 336 },
]

function lookOf({ hard, emphasis }) {
  if (emphasis === "emphasised") return { tone: "soft" }
  if (hard === "Empty text") return { tone: "plain", outline: "dashed" }
  return { tone: "quiet" }
}

export function nodeSpecimens(kit) {
  const cases = [
    ...["default", "emphasised", "muted"].map((emphasis) => ({ emphasis, text: "Take the order" })),
    ...textCases.map(([hard, text]) => ({ hard, text })),
  ]
  return cases.flatMap(({ hard, ...sample }) =>
    sizes.map(({ size, w }) => {
      const props = { ...sample, size, ...lookOf({ hard, ...sample }) }
      const box = { x: 0, y: 0, w, h: 0, rotation: 0, flipH: false, flipV: false }
      const node = kit.part("node", props, { box, sizing: { w: "fixed", h: "hug" } })
      return { props, hard, node }
    }),
  )
}
