import { packageBuild } from "./package-build.mjs"

const fixed = { w: "fixed", h: "fixed" }
const fill = { w: "fill", h: "fill" }
const padding = (t, r, b = t) => ({ t, r, b, l: r })

const devices = [
  { device: "browser", width: 364, chrome: 50 },
  { device: "laptop", width: 416, chrome: 56 },
  { device: "phone", width: 264, chrome: 44 },
  { device: "none", width: 364, chrome: 2 },
]

function screenCases(kit) {
  const label = (name, text) => kit.part("label", { name, text, size: "small", weight: "bold" })
  const caption = (name, text) => kit.part("caption", { name, text, size: "compact" })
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
        kit.part("big-number", { name: "Value", text: "1,248.75", size: "small" }),
        caption("Period", "$M · Europe · FY26"),
      ],
    },
  ]
}

export async function deviceFrameSpecimens(kit, { repo }) {
  const { columnFrame, drawBlock, originBox } = await packageBuild(repo, "@airdesign/taste", "block-tree.js")
  return screenCases(kit).flatMap(({ hard, children }) => {
    const screen = columnFrame("Screen", { sizing: fill, gap: 4, padding: padding(12, 16) }, children)
    const paper = drawBlock({
      ...screen,
      props: { ...screen.props, fills: [{ kind: "solid", color: { var: "background" } }] },
    })
    return devices.map(({ device, width, chrome }, column) => {
      const props = { name: "Device", device }
      const height = (hard === "Empty text" ? 68 : 158) + chrome
      const outline = kit.part("device-frame", props, {
        box: originBox(width, height),
        sizing: fixed,
        children: [paper],
      })
      const node =
        device === "phone"
          ? kit.part(
              "card",
              { name: "Phone panel" },
              {
                box: originBox(312, height + 12),
                sizing: fixed,
                layout: { mode: "column", gap: 0, padding: padding(12, 0, 0), align: "top-center" },
                children: [outline],
              },
            )
          : outline
      return { hard, column, props, node }
    })
  })
}
