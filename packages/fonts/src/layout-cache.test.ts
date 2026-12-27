import { readFile } from "node:fs/promises"
import * as hb from "harfbuzzjs/lazy"
import { expect, test, vi } from "vitest"
import { createFontLayout } from "./layout.js"
import { fontRevision, servedLayout, type LayoutFace } from "./index.js"
import type { LayoutParagraph } from "./layout-contract.js"

const geistRegular = new URL("../../../apps/api/fonts/Geist[wght].ttf", import.meta.url)
const geistItalic = new URL("../../../apps/api/fonts/Geist-Italic[wght].ttf", import.meta.url)
const narrowRegular = new URL("../../../apps/api/fonts/LiberationSansNarrow-Regular.ttf", import.meta.url)

async function loadFaces(layout: Awaited<ReturnType<typeof createFontLayout>>) {
  const [regularBytes, italicBytes, narrowBytes] = await Promise.all([
    readFile(geistRegular),
    readFile(geistItalic),
    readFile(narrowRegular),
  ])
  const regular = await layout.prepareFace({
    revision: fontRevision,
    key: "geist-regular",
    axes: { wght: 400 },
    read: async () => new Uint8Array(regularBytes),
  })
  const bold = await layout.prepareFace({
    revision: fontRevision,
    key: "geist-regular",
    axes: { wght: 700 },
    read: async () => new Uint8Array(regularBytes),
  })
  const italic = await layout.prepareFace({
    revision: fontRevision,
    key: "geist-italic",
    axes: { wght: 400 },
    read: async () => new Uint8Array(italicBytes),
  })
  const narrow = await layout.prepareFace({
    revision: fontRevision,
    key: "narrow-regular",
    axes: {},
    read: async () => new Uint8Array(narrowBytes),
  })
  return { regular, bold, italic, narrow }
}

test("produces bit-for-bit identical flow output for rich text, Vietnamese, curly quotes, CJK, and RTL across cache hits", async () => {
  const layout = await createFontLayout()
  const { regular, bold, italic, narrow } = await loadFaces(layout)

  const cases: {
    readonly name: string
    readonly text: string
    readonly locale: string
    readonly direction: LayoutParagraph["direction"]
    readonly splitAt: number
    readonly width: number
    readonly fallbackFace?: LayoutFace
  }[] = [
    {
      name: "rich-text-european-punctuation",
      text: "Revenue Growth: Q4 EMEA bookings reached €14.2M—up 28% YoY—across “tier-1” accounts’ renewals.",
      locale: "en-US",
      direction: "ltr",
      splitAt: 16,
      width: 260,
    },
    {
      name: "vietnamese-diacritics",
      text: "Chiến lược: Tăng trưởng thị trường Việt Nam và Đông Nam Á vượt mục tiêu 19% nhờ tối ưu hoá.",
      locale: "vi-VN",
      direction: "ltr",
      splitAt: 12,
      width: 260,
    },
    {
      name: "cjk-with-missing-glyph-fallback",
      text: "Japan Rollout: 戦略的市場拡大と収益最適化により導入率が42%向上しました。",
      locale: "ja-JP",
      direction: "ltr",
      splitAt: 15,
      width: 260,
      fallbackFace: narrow,
    },
    {
      name: "rtl-and-bidi-mixed",
      text: "שלום: Revenue 2026 — עברית עם English words inside RTL.",
      locale: "he-IL",
      direction: "rtl",
      splitAt: 6,
      width: 260,
      fallbackFace: narrow,
    },
  ]

  for (const sample of cases) {
    const buildParagraph = (): LayoutParagraph => ({
      text: sample.text,
      locale: sample.locale,
      direction: sample.direction,
      sourceOffsetByTextOffset: [],
      runs: [
        {
          range: { start: 0, end: sample.splitAt },
          size: 16,
          tracking: 0,
          faces: [bold],
          ...(sample.fallbackFace === undefined ? {} : { fallback: () => [sample.fallbackFace!] }),
        },
        {
          range: { start: sample.splitAt, end: sample.text.length },
          size: 16,
          tracking: 0.2,
          faces: [regular, italic],
          ...(sample.fallbackFace === undefined ? {} : { fallback: () => [sample.fallbackFace!] }),
        },
      ],
    })

    const first = layout.flow({
      paragraph: buildParagraph(),
      width: sample.width,
      emergency: false,
      twoLines: false,
      missingFace: regular,
    })
    const second = layout.flow({
      paragraph: buildParagraph(),
      width: sample.width,
      emergency: false,
      twoLines: false,
      missingFace: regular,
    })

    expect(first, sample.name).toBeDefined()
    expect(second, sample.name).toEqual(first)
  }
})

test("shifts cluster and face interval source offsets identically on cached shapeLine hits", async () => {
  const layout = await createFontLayout()
  const { regular, bold } = await loadFaces(layout)

  const prefix = "Header — "
  const body = "Metric: €14.2M Việt Nam"
  const full = prefix + body
  const source = Array.from({ length: full.length + 1 }, (_, at) => at + 100)

  const makeParagraph = (text: string, offsets: readonly number[]): LayoutParagraph => ({
    text,
    locale: "en-US",
    direction: "ltr",
    sourceOffsetByTextOffset: offsets,
    runs: [
      { range: { start: 0, end: text.indexOf(":") + 1 }, size: 16, tracking: 0, faces: [bold] },
      { range: { start: text.indexOf(":") + 1, end: text.length }, size: 16, tracking: 0, faces: [regular] },
    ],
  })

  const atZero = layout.shapeLine({
    paragraph: makeParagraph(body, []),
    range: { start: 0, end: body.length },
    lineEnding: "plain",
  })
  const atOffset = layout.shapeLine({
    paragraph: {
      text: full,
      locale: "en-US",
      direction: "ltr",
      sourceOffsetByTextOffset: source,
      runs: [
        { range: { start: 0, end: prefix.length }, size: 16, tracking: 0, faces: [regular] },
        { range: { start: prefix.length, end: prefix.length + 7 }, size: 16, tracking: 0, faces: [bold] },
        { range: { start: prefix.length + 7, end: full.length }, size: 16, tracking: 0, faces: [regular] },
      ],
    },
    range: { start: prefix.length, end: full.length },
    lineEnding: "plain",
  })

  expect(atZero.kind).toBe("shaped")
  expect(atOffset.kind).toBe("shaped")
  if (atZero.kind === "shaped" && atOffset.kind === "shaped") {
    expect(atOffset.advance).toBe(atZero.advance)
    expect(atOffset.range).toEqual({ start: 100 + prefix.length, end: 100 + full.length })
    expect(atOffset.glyphs.map((g) => g.cluster)).toEqual(atZero.glyphs.map((g) => 100 + prefix.length + g.cluster))
    expect(atOffset.glyphs.map((g) => g.x)).toEqual(atZero.glyphs.map((g) => g.x))
    expect(atOffset.faces.map((f) => f.range)).toEqual(
      atZero.faces.map((f) => ({ start: 100 + prefix.length + f.range.start, end: 100 + prefix.length + f.range.end })),
    )
  }
})

test("reuses cached line shaping across sequential keystrokes in rich non-ASCII paragraphs", async () => {
  const layout = await createFontLayout()
  const { regular, bold } = await loadFaces(layout)
  const getGlyphInfos = vi.spyOn(hb.Buffer.prototype, "getGlyphInfos")

  const base =
    "Strategic Priorities: Next quarter’s roadmap focuses on sub-16ms rich-text editing latency, “zero-jank” layout stability, and seamless bilingual exports across English, Tiếng Việt, and "
  const leadEnd = 22
  const runFlow = (suffix: string) => {
    const text = base + suffix
    return servedLayout(
      layout,
      {
        text,
        runs: [
          { font: "Geist", bold: true, italic: false, size: 16, tracking: 0, range: { start: 0, end: leadEnd } },
          {
            font: "Geist",
            bold: false,
            italic: false,
            size: 16,
            tracking: 0,
            range: { start: leadEnd, end: text.length },
          },
        ],
        width: 360,
        emergency: false,
        twoLines: false,
      },
      "en-US",
      (request) => (request.weight >= 600 ? bold : regular),
    )
  }

  runFlow("")
  getGlyphInfos.mockClear()
  const typed = "global decks — Q1!"
  for (let i = 1; i <= typed.length; i += 1) {
    const res = runFlow(typed.slice(0, i))
    expect(res).toBeDefined()
  }
  expect(getGlyphInfos.mock.calls.length).toBeLessThan(typed.length * 4)
  getGlyphInfos.mockRestore()
})

test("stays bounded under heavy distinct line shaping without corrupting cached results", async () => {
  const layout = await createFontLayout()
  const { regular, bold } = await loadFaces(layout)

  const shapeSample = (label: string) => {
    const text = `Metric ${label}: €${label} — Việt`
    const colon = text.indexOf(":") + 1
    return layout.shapeLine({
      paragraph: {
        text,
        locale: "en-US",
        direction: "ltr",
        sourceOffsetByTextOffset: [],
        runs: [
          { range: { start: 0, end: colon }, size: 16, tracking: 0, faces: [bold] },
          { range: { start: colon, end: text.length }, size: 16, tracking: 0, faces: [regular] },
        ],
      },
      range: { start: 0, end: text.length },
      lineEnding: "plain",
    })
  }

  const first = shapeSample("0000")
  for (let i = 1; i <= 1100; i += 1) shapeSample(String(i).padStart(4, "0"))
  const afterEviction = shapeSample("0000")
  expect(afterEviction).toEqual(first)
})
