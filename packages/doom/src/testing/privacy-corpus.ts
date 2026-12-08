import { applyEdit } from "../history/apply-edit.js"
import { type Grown, type TreeNode, type TreeSlide, doomFromTree } from "../history/doom-tree.js"
import type { Doom, Write } from "../model/doom.js"
import { type NodeId, rev } from "../model/ids.js"
import type { Paint } from "../model/paint.js"
import { isRefusal } from "../model/refusal.js"
import { textOf } from "./sample-deck.js"
import type { Span, Text } from "../model/text.js"
import { column, padding, plainTheme, row, spot } from "./doom-fixtures-art.js"

export type CorpusDeck = {
  readonly name: string
  readonly doom: Doom
  readonly slides: readonly NodeId[]
  readonly secrets: readonly string[]
  readonly assets: readonly string[]
  readonly kept: { readonly links: readonly NodeId[] }
}

const logoAsset = "5f1e4c0a9b7d2e8f6a3c1b0d9e8f7a6b5c4d3e2f1a0b9c8d7e6f5a4b3c2d1e0f"
const portraitAsset = "a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718293a4b5c6d7e8f90"

function spanned(parts: readonly (readonly [string, Omit<Span, "end">])[], extra: Partial<Text> = {}): Text {
  let at = 0
  const spans: Span[] = []
  for (const [chars, look] of parts) {
    at += chars.length
    spans.push({ ...look, end: at })
  }
  const chars = parts.map(([part]) => part).join("")
  return { ...textOf(chars), spans, ...extra }
}

const text = (name: string, chars: string | Text, x: number, y: number, w: number, h: number, more = {}): TreeNode => ({
  type: "shape",
  name,
  props: { box: spot(x, y, w, h), text: typeof chars === "string" ? textOf(chars) : chars, ...more },
})

const titled = (chars: string, name = "Title"): TreeNode =>
  text(name, { ...textOf(chars), style: "title" }, 120, 80, 1680, 140, { role: "title" })

const image = (asset: string): Paint => ({ kind: "image", asset, fit: "fill" })

const notes = (chars: string) => ({ notes: textOf(chars) })

function landed(grown: Grown, writes: readonly Write[]): Doom {
  if (writes.length === 0) return grown.doom
  const next = applyEdit(grown.doom, {
    once: "corpus",
    author: { kind: "person", id: "corpus" },
    writes: writes.map((write) => {
      const base = grown.doom.revs.get(write.node)?.get(write.prop)
      return base === undefined ? write : { ...write, base }
    }),
    rev: rev(grown.doom.rev + 1),
  })
  if (isRefusal(next)) throw new Error(`corpus refused ${JSON.stringify(next)}`)
  return next
}

function rowOf(grown: Grown): NodeId {
  const slide = grown.doom.nodes.get(grown.slides[0]!) as { readonly parent?: { readonly id: NodeId } }
  return slide.parent!.id
}

function deck(
  name: string,
  title: string,
  slides: readonly TreeSlide[],
  secrets: readonly string[],
  after: (grown: Grown) => readonly Write[] = () => [],
  kept: (grown: Grown) => readonly NodeId[] = () => [],
  assets: readonly string[] = [],
): CorpusDeck {
  const grown = doomFromTree({ theme: plainTheme, name: title, slides })
  const doom = landed(grown, after(grown))
  return {
    name,
    doom,
    slides: grown.slides.filter((slide) => (doom.nodes.get(slide) as { readonly parent?: unknown }).parent !== null),
    secrets,
    assets,
    kept: { links: kept(grown) },
  }
}

const fundraising = deck(
  "fundraising metrics",
  "Halvorsen Robotics Series B",
  [
    {
      name: "Halvorsen cover",
      props: notes("Brightwater Capital term sheet: $240M pre, close by 14 March."),
      children: [
        titled("Halvorsen Robotics: Series B"),
        text("Tagline", "Warehouse arms that pay back in 9 weeks", 120, 260, 1200, 80),
      ],
    },
    {
      name: "Traction",
      children: [
        titled("ARR grew 214% to $18.4M"),
        {
          type: "frame",
          name: "KPI row",
          props: { box: spot(120, 300, 1680, 260), layout: row({}, 40, padding(0)) },
          children: [
            {
              type: "frame",
              name: "ARR card",
              props: {
                box: spot(0, 0, 520, 260),
                layout: column({}, 12, padding(24)),
                origin: { block: "kpi", props: { value: "$18.4M", label: "Halvorsen ARR" } },
              },
              children: [
                text("Value", { ...textOf("$18.4M"), style: "bigNumber" }, 0, 0, 472, 120),
                text("Label", "Annual recurring revenue", 0, 0, 472, 40),
              ],
            },
            {
              type: "frame",
              name: "Burn card",
              props: { box: spot(0, 0, 520, 260), layout: column({}, 12, padding(24)) },
              children: [
                text("Value", { ...textOf("$1.9M/mo"), style: "bigNumber" }, 0, 0, 472, 120),
                text("Label", "Net burn, runway 27 months", 0, 0, 472, 40),
              ],
            },
          ],
        },
      ],
    },
  ],
  ["Halvorsen", "Brightwater", "$240M", "214%", "18.4", "$1.9M", "27 months", "9 weeks", "14 March"],
)

const clientLogos = deck(
  "client logos and links",
  "Customer proof",
  [
    {
      name: "Customers",
      children: [
        titled("Trusted by Northwind Health and Calderon Freight"),
        {
          type: "shape",
          name: "Northwind logo",
          props: {
            box: spot(120, 320, 320, 160),
            geometry: { kind: "rect" },
            fills: [image(logoAsset)],
            link: "https://brightwater-capital.com/deal-room",
          },
        },
        {
          type: "frame",
          name: "Calderon portrait",
          props: {
            box: spot(500, 320, 320, 160),
            fills: [{ ...image(portraitAsset), opacity: 0.8 }],
            strokes: [image(logoAsset)],
          },
        },
        text("Contact", "Write to us", 120, 560, 1400, 60),
      ],
    },
    {
      name: "Appendix",
      props: { fills: [image(portraitAsset)] },
      children: [titled("Appendix")],
    },
  ],
  ["Northwind", "Calderon", "brightwater-capital.com", "priya.raman", "northwind-health", logoAsset, portraitAsset],
  (grown) => [
    {
      node: grown.ids["Contact"]!,
      prop: "text",
      value: spanned([
        ["Write to ", {}],
        ["priya.raman@northwind-health.org", { link: "mailto:priya.raman@northwind-health.org", underline: true }],
        [" or read ", {}],
        ["the appendix", { link: grown.slides[1]! }],
      ]),
    },
  ],
  (grown) => [grown.slides[1]!],
  [logoAsset, portraitAsset],
)

const confidentialNames = deck(
  "confidential notes and names",
  "Project Bluefin restructuring",
  [
    {
      name: "Layoffs plan Q3",
      props: notes("Marta Okonkwo leaves in March. Keep this from the Lisbon team."),
      children: [
        titled("Org changes"),
        text("Marta Okonkwo salary 212k", "Leadership", 120, 300, 600, 60),
        {
          type: "frame",
          name: "Lisbon office closure",
          props: { box: spot(120, 400, 600, 200) },
          children: [text("Okonkwo note", "Details follow", 0, 0, 400, 60)],
        },
      ],
    },
  ],
  ["Bluefin", "Layoffs", "Okonkwo", "Marta", "Lisbon", "212k"],
  (grown) => [{ node: rowOf(grown), prop: "name", value: "Bluefin internal only" }],
)

const tombstoned = deck(
  "tombstones and rich spans",
  "Quarterly review",
  [
    {
      name: "Review",
      children: [
        titled("Quarter in review"),
        text(
          "Bookings",
          spanned([
            ["Q3 bookings beat plan by ", {}],
            ["38%", { bold: true, color: { var: "accent1" } }],
            [" at ", {}],
            ["Vantorra", { italic: true, link: "https://vantorra.example.net/q3" }],
            ["\nRenewals held steady", { size: 18 }],
          ]),
          120,
          300,
          1400,
          120,
        ),
        text("Zephyrine merger", "Zephyrine merger closes Friday", 120, 500, 800, 60),
      ],
    },
    { name: "Zephyrine terms", props: notes("Zephyrine pays 4.1x revenue"), children: [titled("Zephyrine terms")] },
  ],
  ["Zephyrine", "Vantorra", "38%", "4.1x"],
  (grown) => [
    { node: grown.ids["Zephyrine merger"]!, prop: "parent", value: null },
    { node: grown.slides[1]!, prop: "parent", value: null },
  ],
)

const languages = deck(
  "Vietnamese and Japanese text",
  "Báo cáo Hoàng Phát",
  [
    {
      name: "Hoàng Phát",
      props: notes("Ông Trần Văn Bảo duyệt trước ngày 5"),
      children: [
        titled("Doanh thu Hoàng Phát tăng 45%"),
        text(
          "Vietnamese",
          spanned(
            [
              ["Công ty ", {}],
              ["Hoàng Phát", { bold: true }],
              [" mở rộng sang Đà Nẵng\nLợi nhuận ", {}],
              ["7,8 tỷ đồng", { color: { var: "accent2" } }],
            ],
            { language: "vi" },
          ),
          120,
          300,
          1400,
          140,
        ),
        text(
          "Japanese",
          spanned(
            [
              ["株式会社", {}],
              ["サクラ精機", { bold: true }],
              ["の売上高は", {}],
              ["12億円", { color: { var: "accent1" } }],
              ["\n🚀 𠮷野家と提携", { italic: true }],
            ],
            { language: "ja" },
          ),
          120,
          480,
          1400,
          140,
        ),
      ],
    },
  ],
  ["Hoàng Phát", "Đà Nẵng", "Trần Văn Bảo", "サクラ精機", "12億", "45%", "7,8", "𠮷野家"],
)

const kpiCell = (name: string, chars: string): TreeNode => ({
  type: "shape",
  name,
  props: {
    box: spot(0, 0, 112, 48),
    sizing: { w: "fixed", h: "fixed" },
    text: { ...textOf(chars), resize: "fixed" as const, wrap: "none" as const },
  },
})

const tableRow = (cells: readonly string[], at: number): TreeNode => ({
  type: "frame",
  name: `Row ${String(at)}`,
  props: { box: spot(0, 0, 1680, 48), layout: row({}, 20, padding(0)) },
  children: cells.map((cell, index) => kpiCell(`Cell ${String(at)}.${String(index)}`, cell)),
})

const denseTable = deck(
  "dense KPI table",
  "Regional P&L",
  [
    {
      name: "Regional P&L",
      children: [
        titled("Ostrava plant margin fell to 11.2%"),
        {
          type: "frame",
          name: "P&L table",
          props: { box: spot(120, 280, 1680, 400), layout: column({}, 8, padding(0)) },
          children: [
            tableRow(["Region", "Revenue", "EBITDA", "Margin", "Headcount"], 0),
            tableRow(["Ostrava", "$4,215,880", "$472,180", "11.2%", "1,284"], 1),
            tableRow(["Gdańsk", "$3,906,105", "$611,940", "15.7%", "947"], 2),
            tableRow(["Kraków", "$2,118,377", "$208,603", "9.8%", "612"], 3),
          ],
        },
      ],
    },
  ],
  [
    "Ostrava",
    "Gdańsk",
    "Kraków",
    "4,215,880",
    "472,180",
    "3,906,105",
    "611,940",
    "2,118,377",
    "208,603",
    "11.2%",
    "15.7%",
    "1,284",
  ],
)

const plotted = (name: string, plot: object, props: object = {}): TreeNode => ({
  type: "shape",
  name,
  props: { box: spot(0, 0, 10, 10), plot, ...props } as NonNullable<TreeNode["props"]>,
})

const charts = deck(
  "bar, line and area charts",
  "Plant output",
  [
    {
      name: "Output",
      children: [
        titled("Output by plant"),
        {
          type: "frame",
          name: "Bars",
          props: {
            box: spot(120, 280, 800, 600),
            layout: {
              mode: "plot",
              x: { kind: "band", count: 3, share: 0.6 },
              y: { kind: "linear", min: 0, max: 4215880 },
              padding: padding(0),
            },
          },
          children: [
            plotted("Ostrava bar", { x: 0, y: [0, 3906105] }),
            plotted("Gdańsk bar", { x: 1, y: [0, 2118377] }),
            plotted("Kraków bar", { x: 2, y: 1830467 }),
          ],
        },
        {
          type: "frame",
          name: "Trend",
          props: {
            box: spot(1000, 280, 800, 600),
            layout: {
              mode: "plot",
              x: { kind: "linear", min: 2019, max: 2024 },
              y: { kind: "linear", min: 0, max: 100 },
              padding: padding(0),
            },
          },
          children: [
            {
              type: "shape",
              name: "Series: Ostrava",
              props: { box: spot(0, 0, 800, 600), geometry: { kind: "path", d: "M0 0.5662 L0.5 0.3002 L1 0.1265" } },
            },
            {
              type: "shape",
              name: "Band",
              props: {
                box: spot(0, 0, 800, 600),
                geometry: { kind: "path", d: "M0 0.7319 L0.5 0.6427 L1 0.4836 L1 1 L0.5 1 L0 1 Z" },
              },
            },
          ],
        },
      ],
    },
  ],
  [
    "Ostrava",
    "Gdańsk",
    "Kraków",
    "3906105",
    "2118377",
    "1830467",
    "4215880",
    "0.5662",
    "0.3002",
    "0.1265",
    "0.7319",
    "0.6427",
    "0.4836",
  ],
)

const decorated = deck(
  "decorations, bounds and fonts",
  "Brand kit",
  [
    {
      name: "Brand",
      children: [
        titled("Ⓝⓞⓡⓣⓗⓦⓘⓝⓓ 🅰🅲🅼🅴 𝐊𝐞𝐬𝐭𝐫𝐞𝐥"),
        text(
          "Signals",
          spanned([
            ["Hal\u200bvor\u202esen ٣٩٠٦ 🇨🇿 ½ ", {}],
            ["Brightwater", { font: "Northwind Corporate Serif" }],
          ]),
          120,
          260,
          1600,
          120,
        ),
        {
          type: "shape",
          name: "Swatch",
          props: { box: spot(120, 420, 200, 200), bound: { "fills.0.color": "part.northwind.navy" } },
        },
      ],
    },
  ],
  [
    "Ⓝⓞⓡⓣⓗⓦⓘⓝⓓ",
    "🅰🅲🅼🅴",
    "𝐊𝐞𝐬𝐭𝐫𝐞𝐥",
    "\u200b",
    "\u202e",
    "٣٩٠٦",
    "🇨🇿",
    "½",
    "Brightwater",
    "northwind",
    "Northwind Corporate",
  ],
  (grown) => {
    const deckNode = [...grown.doom.nodes.values()].find((node) => node.type === "deck")!
    return [
      {
        node: deckNode.id,
        prop: "theme",
        value: { ...plainTheme, fonts: { heading: "Northwind Corporate Sans", body: "Inter" } },
      },
    ]
  },
)

export const privacyCorpus: readonly CorpusDeck[] = [
  fundraising,
  clientLogos,
  confidentialNames,
  tombstoned,
  languages,
  denseTable,
  charts,
  decorated,
]
