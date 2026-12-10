import { callTool, type Session } from "@airdesign/agent"
import { memoryDecks } from "@airdesign/agent/testing/evals"
import { catalog, projectTools } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"

import { FontMetrics } from "../../platform/font-metrics.js"
import { FontSource } from "../../platform/font-source.js"
const names = Object.fromEntries(projectTools(catalog).map((tool) => [tool.op, tool.name])) as Record<string, string>
const theme = { ...testTheme, fonts: { heading: "Geist", body: "Geist" } }
export const box = (x: number, y: number, w: number, h: number) => ({
  x,
  y,
  w,
  h,
  rotation: 0,
  flipH: false,
  flipV: false,
})
export const text = (words: string, at: ReturnType<typeof box>) => ({
  type: "shape" as const,
  props: { box: at, text: doom.textFromMarkdown(words, "body") },
})
export const grid = (at: number) => box((at % 50) * 38, Math.floor(at / 50) * 10, 36, 10)
export const short = "Revenue grew 12% in Q3"
const nonLatin = "Doanh thu tăng — الإيرادات نمت — 收入增长 — 매출 증가"

type Children = Parameters<typeof doom.doomFromTree>[0]["slides"][number]["children"]
export const deck = (...slides: Children[]) =>
  doom.doomFromTree({ theme, slides: slides.map((children) => ({ children })) }).doom
export const many = <T>(count: number, layer: (at: number) => T): T[] =>
  Array.from({ length: count }, (_, at) => layer(at))

const tint = [{ kind: "solid" as const, color: { var: "background2" as const } }]
export const ink = [{ kind: "solid" as const, color: { var: "text" as const } }]
export const named = (name: string, at: ReturnType<typeof box>, words: string, more = {}) => ({
  type: "shape" as const,
  name,
  props: { box: at, text: doom.textFromMarkdown(words, "body"), ...more },
})
const joined = (from: string, to: string, sites: readonly ["b" | "r", "t" | "l"], route: "straight" | "elbow") => ({
  type: "shape" as const,
  props: (ids: Record<string, doom.NodeId>) => ({
    geometry: {
      kind: "line" as const,
      start: { node: ids[from]!, site: sites[0] },
      end: { node: ids[to]!, site: sites[1] },
      route,
      arrows: ["none", "arrow"] as const,
    },
    strokes: ink,
  }),
})

const table = () =>
  deck(
    many(15, (row) => [
      ...many(20, (column) =>
        text(
          row === 0
            ? `Q${String((column % 4) + 1)} FY${String(20 + column)}`
            : column === 0
              ? `Region ${String(row)}`
              : `${String((row * column) % 97)}.${String(column)}`,
          box(40 + column * 92, 80 + row * 60, 90, 56),
        ),
      ),
      { type: "shape" as const, props: { box: box(40, 138 + row * 60, 1840, 1), fills: ink } },
    ]).flat(),
  )

const architecture = () =>
  deck([
    ...many(150, (at) =>
      named(
        `b${String(at)}`,
        box(20 + (at % 15) * 125, 20 + Math.floor(at / 15) * 105, 100, 60),
        `Service ${String(at)}`,
        {
          fills: tint,
          strokes: ink,
        },
      ),
    ),
    ...many(200, (at) => {
      const from = at % 150
      const to = at < 135 ? from + 15 : (from + 1) % 150
      return joined(
        `b${String(from)}`,
        `b${String(to)}`,
        at < 135 ? ["b", "t"] : ["r", "l"],
        at % 3 === 0 ? "elbow" : "straight",
      )
    }).filter((_, at) => at < 135 || (at % 150) + 1 < 150),
  ])

const orgChart = () =>
  deck([
    ...many(250, (at) =>
      named(
        `p${String(at)}`,
        box(10 + (at % 25) * 76, 10 + Math.floor(at / 25) * 106, 72, 80),
        `Ana Nguyen ${String(at)}\nVP Sales`,
        {
          fills: tint,
        },
      ),
    ),
    ...many(225, (at) => joined(`p${String(at)}`, `p${String(at + 25)}`, ["b", "t"], "elbow")),
  ])

export const crossing = (count: number, at: number, label: string | null, route: "straight" | "elbow" | "curve") => ({
  type: "shape" as const,
  props: {
    geometry: {
      kind: "line" as const,
      start: { x: (at * 1900) / count, y: 0 },
      end: { x: 1900 - (at * 1900) / count, y: 1080 },
      route,
      arrows: ["arrow", "arrow"] as const,
    },
    strokes: ink,
    ...(label === null ? {} : { text: doom.textFromMarkdown(label, "body") }),
  },
})
export const labelled = (labels: number, plain: number, label = "label") => [
  ...many(labels, (at) => crossing(labels, at, label, "curve")),
  ...many(plain, (at) => crossing(plain, at, null, "curve")),
]
const labelledJoin = (
  from: string,
  to: string,
  sites: readonly ["b" | "r", "t" | "l"],
  route: "straight" | "elbow",
  label: string,
) => ({
  type: "shape" as const,
  props: (ids: Record<string, doom.NodeId>) => ({
    geometry: {
      kind: "line" as const,
      start: { node: ids[from]!, site: sites[0] },
      end: { node: ids[to]!, site: sites[1] },
      route,
      arrows: ["none", "arrow"] as const,
    },
    strokes: ink,
    text: doom.textFromMarkdown(label, "body"),
  }),
})

export const hostile: Record<string, () => doom.Doom> = {
  "80 labelled crossing curves": () => deck(labelled(80, 0)),
  "40 labelled and 160 plain crossing curves": () => deck(labelled(40, 160)),
  "150 labelled and 350 plain crossing curves beside 500 texts": () =>
    deck([
      ...many(500, (at) => text("Q3 revenue", box((at % 25) * 76, Math.floor(at / 25) * 54, 70, 50))),
      ...labelled(150, 350, "a longer label here"),
    ]),
  "4,990 text layers on one slide": () => deck(many(4_990, (at) => text(short, grid(at)))),
  "4,989 shapes and one text layer": () =>
    deck([...many(4_989, (at) => ({ type: "shape" as const, props: { box: grid(at) } })), text(short, grid(0))]),
  "1,000 text layers on one spot": () => deck(many(1_000, () => text("Q3 12%", box(100, 100, 600, 200)))),
  "300 narrow texts over one another": () =>
    deck(many(300, (at) => text("ab ".repeat(11), box(100 + (at % 3), 100, 6, 40)))),
  "4,600 full-slide fills under 300 texts": () =>
    deck([
      ...many(4_600, () => ({ type: "shape" as const, props: { box: box(0, 0, 1920, 1080), fills: ink } })),
      ...many(300, (at) => text(short, box((at % 20) * 96, Math.floor(at / 20) * 70, 90, 60))),
    ]),
  "500 elbow lines over 300 texts": () =>
    deck([
      ...many(300, (at) =>
        named(`t${String(at)}`, box((at % 20) * 96, Math.floor(at / 20) * 70, 90, 60), short, { fills: ink }),
      ),
      ...many(500, (at) => joined(`t${String(at % 300)}`, `t${String((at * 7 + 13) % 300)}`, ["b", "t"], "elbow")),
    ]),
  "a narrow column of 8,000 characters under another text": () =>
    deck([text("ab ".repeat(2_660), box(100, 100, 4, 40)), text("cd ".repeat(600), box(100, 100, 4, 40))]),
  "50 slides of 98 text layers": () => deck(...many(50, () => many(98, (at) => text(short, grid(at))))),
}

export const acrossTheSlide = () =>
  deck([
    ...many(150, (at) =>
      named(
        `b${String(at)}`,
        box(20 + (at % 15) * 125, 20 + Math.floor(at / 15) * 105, 100, 60),
        `Service ${String(at)}`,
        {
          fills: tint,
        },
      ),
    ),
    ...many(200, (at) =>
      labelledJoin(`b${String(at % 150)}`, `b${String((at * 7 + 15) % 150)}`, ["b", "t"], "straight", "calls"),
    ),
  ])

export const checked: Record<string, () => doom.Doom> = {
  "an org chart of 250 names with labelled connectors": () =>
    deck([
      ...many(250, (at) =>
        named(
          `p${String(at)}`,
          box(10 + (at % 25) * 76, 10 + Math.floor(at / 25) * 106, 72, 80),
          `Ana Nguyen ${String(at)}`,
          {
            fills: tint,
          },
        ),
      ),
      ...many(225, (at) => labelledJoin(`p${String(at)}`, `p${String(at + 25)}`, ["b", "t"], "elbow", "reports")),
    ]),
  "an architecture of 150 boxes and 200 labelled lines": () =>
    deck([
      ...many(150, (at) =>
        named(
          `b${String(at)}`,
          box(20 + (at % 15) * 125, 20 + Math.floor(at / 15) * 105, 100, 60),
          `Service ${String(at)}`,
          {
            fills: tint,
            strokes: ink,
          },
        ),
      ),
      ...many(200, (at) => {
        const from = at % 150
        const to = at < 135 ? from + 15 : (from + 1) % 150
        return labelledJoin(
          `b${String(from)}`,
          `b${String(to)}`,
          at < 135 ? ["b", "t"] : ["r", "l"],
          at % 3 === 0 ? "elbow" : "straight",
          "calls",
        )
      }),
    ]),
  "a 20 by 15 table": table,
  "an architecture of 150 labelled boxes and 200 lines": architecture,
  "an org chart of 250 names": orgChart,
  "non-Latin text in 200 layers": () =>
    deck(many(200, (at) => text(nonLatin, box((at % 10) * 190, Math.floor(at / 10) * 42, 180, 40)))),
  "50 slides of 40 text layers": () =>
    deck(...many(50, () => many(40, (at) => text(short, box((at % 8) * 230, Math.floor(at / 8) * 200, 220, 100))))),
}

export async function agentOn(make: () => doom.Doom) {
  const metrics = new FontMetrics(new FontSource(undefined))
  const fold = make()
  const host = {
    ...memoryDecks(() => fold),
    measure: (
      folds: readonly doom.Doom[],
      layers?: readonly doom.NodeId[],
      extra?: readonly string[],
      scope?: readonly doom.NodeId[],
    ) => metrics.measure(folds, Number.POSITIVE_INFINITY, layers, extra, scope),
  }
  let minted = 0
  const session: Session = { agent: "aira", mint: () => `m${String((minted += 1))}` }
  const call = async (script: string, deck?: string) => {
    session.once = `turns${String((minted += 1))}`
    const { fields } = await callTool(
      names.execute!,
      { script, ...(deck === undefined ? {} : { deck }) },
      session,
      host,
    )
    if (fields.ok !== true) throw new Error(JSON.stringify(fields))
    return fields
  }
  const { deck } = (await call("createDeck()")) as { deck: string }
  return { fold, decks: host.decks, run: (script: string) => call(script, deck) }
}
