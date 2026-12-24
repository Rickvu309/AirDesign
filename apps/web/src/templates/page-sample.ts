import * as doom from "@airdesign/doom"
import { sampleDeck } from "@/samples/sample-slides"

const margin = 88
const width = 904

const box = (x: number, y: number, w: number, h: number) => ({ x, y, w, h, rotation: 0, flipH: false, flipV: false })

const words = (
  chars: string,
  y: number,
  style: doom.TextStyleName,
  color: doom.Color = { var: "text" },
  x = margin,
  w = width,
): doom.TreeNode => ({
  type: "shape",
  name: chars,
  props: {
    box: box(x, y, w, 40),
    text: { chars, spans: [{ end: chars.length, color }], paras: [{}], style, resize: "height", alignV: "top" },
  },
})

const block = (name: string, at: ReturnType<typeof box>, color: doom.Color): doom.TreeNode => ({
  type: "shape",
  name,
  props: { box: at, fills: [{ kind: "solid", color }] },
})

const rule = (y: number) => block("rule", box(margin, y, width, 2), { var: "text2", tint: 0.7 })

const white: doom.Color = { var: "background" }
const pale: doom.Color = { var: "accent2", tint: 0.72 }

const poster: doom.TreeSlide = {
  name: "Launch poster",
  props: { fills: [{ kind: "solid", color: { var: "accent1" } }] },
  children: [
    words("Product launch, 12 March", 96, "label", pale),
    words("Meet the new way to plan your week", 156, "display", white),
    words("Doors open at 6 pm. Bring a teammate.", 392, "body", pale),
    block("sun", box(margin, 560, width, 500), { var: "accent2" }),
    block("ground", box(margin, 860, width, 200), { var: "accent3" }),
    words("Hall 4, Riverside Campus", 1132, "heading", white),
    words("Free entry with a seat booked online", 1196, "caption", pale),
  ],
}

const figure = (value: string, label: string, x: number) => [
  words(value, 400, "bigNumber", { var: "accent1" }, x, 280),
  words(label, 500, "caption", { var: "text2" }, x, 280),
]

const report: doom.TreeSlide = {
  name: "One-page report",
  children: [
    words("Quarterly update", 96, "label", { var: "accent2" }),
    words("Three wins and one risk to watch", 148, "title"),
    rule(344),
    ...figure("18%", "Revenue growth", margin),
    ...figure("34%", "Gross margin", margin + 312),
    ...figure("140", "New customers", margin + 624),
    rule(588),
    words("What went well", 640, "heading"),
    words("Two regions passed plan, and renewals closed a month early.", 704, "body", { var: "text2" }),
    words("What to watch", 868, "heading"),
    words("Hiring is six weeks behind. Two offers go out this week.", 932, "body", { var: "text2" }),
    words("Source: Sample internal dataset", 1224, "caption", { var: "text2" }),
  ],
}

function pageFold(slides: readonly doom.TreeSlide[]): doom.Doom {
  const { theme } = doom.deckOf(sampleDeck.doom)
  const grown = doom.doomFromTree({ theme, size: { w: 1080, h: 1350 }, slides })
  const nodes = new Map(grown.doom.nodes)
  for (const [id, node] of nodes) if (node.type === "deck") nodes.set(id, { ...node, product: "page" })
  return { ...grown.doom, nodes }
}

export const samplePages = { poster: pageFold([poster, report]), report: pageFold([report]) }
