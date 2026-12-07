import { columnFrame, drawBlock, originBox, type TemplateNode } from "../../block-tree.js"
import type { Kit } from "../../parts/define-part.js"
import type { Case, PartSample } from "./sample.js"

const fixed = { w: "fixed", h: "fixed" } as const
const fill = { w: "fill", h: "fill" } as const
const padding = (t: number, r: number, b = t) => ({ t, r, b, l: r })

const devices = [
  { device: "browser", width: 560, height: 330, screen: padding(20, 24) },
  { device: "laptop", width: 600, height: 340, screen: padding(20, 24) },
  { device: "phone", width: 360, height: 420, screen: padding(36, 30, 16) },
  { device: "none", width: 560, height: 290, screen: padding(20, 24) },
]

function screenCases(kit: Kit): readonly (Case & { readonly children: readonly TemplateNode[] })[] {
  const label = (name: string, text: string) => kit.part("label", { name, text, size: "regular", weight: "bold" })
  const caption = (name: string, text: string) => kit.part("caption", { name, text, size: "body" })
  return [
    {
      children: [
        label("Recent decks", "Recent decks"),
        caption("First deck", "Terminal visit"),
        caption("Second deck", "Hiring plan 2027"),
        caption("Third deck", "Board update, Q3"),
      ],
    },
    {
      hard: "Long text",
      children: [
        label("Recent decks", "Recent decks"),
        caption("Deck", "Review capacity for the winter sailing schedule"),
      ],
    },
    { hard: "Empty text", children: [] },
    {
      hard: "Number text",
      children: [
        label("Metric", "Freight revenue"),
        kit.part("big-number", { name: "Value", text: "1,248.75", size: "medium" }),
        caption("Period", "$M · Europe · FY26"),
      ],
    },
  ]
}

export function deviceFrameSpecimens(kit: Kit): readonly PartSample[] {
  return screenCases(kit).flatMap(({ hard, children }) => {
    const drawPaper = (screenPadding: ReturnType<typeof padding>, radius: number | readonly number[]) => {
      const screen = columnFrame("Screen", { sizing: fill, gap: 6, padding: screenPadding }, children)
      return drawBlock({
        ...screen,
        props: { ...screen.props, radius, fills: [{ kind: "solid", color: { var: "background" } }] },
      })
    }
    return devices.map(({ device, width, height, screen }, column) => {
      const props = { name: "Device", device }
      const phone = device === "phone"
      const outline = kit.part("device-frame", props, {
        box: originBox(width, height),
        sizing: fixed,
        children: [drawPaper(screen, phone ? [0, 0, 48, 48] : 0)],
      })
      const node = phone
        ? drawBlock({
            type: "frame",
            name: "Phone body",
            props: {
              box: originBox(width, height + 16),
              sizing: fixed,
              radius: 64,
              clip: true,
              fills: [{ kind: "solid", color: { var: "text" } }],
              layout: { mode: "column", gap: 0, padding: { t: 0, r: 0, b: 16, l: 0 }, align: "top-left" },
            },
            children: [outline],
          })
        : outline
      return { hard, column, props, node }
    })
  })
}
