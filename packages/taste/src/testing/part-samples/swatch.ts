import type { Kit } from "../../parts/define-part.js"
import type { Case, PartSample, SampleNode } from "./sample.js"

const sizes = [
  { width: 24, height: 16, labelWidth: 368 },
  { width: 32, height: 20, labelWidth: 368 },
  { width: 52, height: 32, labelWidth: 368 },
]

const cases: readonly (Case & { readonly mark: string; readonly words: string; readonly color?: string })[] = [
  { mark: "path", words: "Highlighted path" },
  { mark: "highlighted-node", words: "Critical path", emphasis: "emphasised" },
  { mark: "group", words: "Trust boundary", emphasis: "muted" },
  { mark: "near-critical-node", words: "Near-critical · Up to 4 working days of total float", hard: "Long text" },
  { mark: "square", color: "accent2", words: "", hard: "Empty text" },
  { mark: "square", color: "accent1", words: "1,248.75", hard: "Number text" },
]

const box = (w: number, h: number, x = 0, y = 0) => ({ x, y, w, h, rotation: 0, flipH: false, flipV: false })
const fixed = { w: "fixed", h: "fixed" }

export function swatchSpecimens(kit: Kit): readonly PartSample[] {
  return cases.flatMap(({ mark, words, emphasis = "default", color, hard }) => {
    const props = { mark, ...(color === undefined ? {} : { color }) }
    const key = kit.part("legend", { name: "Key", entries: [{ part: "swatch", words, props }] })
    const [swatch] = (key.children as readonly SampleNode[])[0]!.children as readonly [SampleNode]
    return sizes.map(({ width, height, labelWidth }, column) => ({
      hard,
      props: { ...props, emphasis },
      column,
      empty: words === "",
      node: {
        type: "frame",
        name: "Swatch with label",
        props: {
          box: box(width + 12 + labelWidth, 72),
          sizing: fixed,
          layout: { mode: "row", gap: 12, padding: { t: 0, r: 0, b: 0, l: 0 }, align: "center-left" },
        },
        children: [
          {
            type: "frame",
            name: "Mark slot",
            props: { box: box(width, height), sizing: fixed },
            children: [
              {
                ...swatch,
                props: {
                  ...swatch.props,
                  box: box(mark === "square" ? height : width, height),
                  sizing: fixed,
                  absolute: true,
                },
              },
            ],
          },
          ...(words === ""
            ? []
            : [
                kit.part(
                  "label",
                  { name: "Key label", text: words, size: "caption", fit: "wrap", emphasis },
                  { box: box(labelWidth, 0), sizing: { w: "fixed", h: "hug" } },
                ),
              ]),
        ],
      },
    }))
  })
}
