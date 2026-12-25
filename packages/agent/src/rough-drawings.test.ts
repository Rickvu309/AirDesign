import type { ProductSize } from "@airdesign/doom"
import { formats, productFormats } from "@airdesign/taste"
import { layOutFromDrafts, layOutFromPrints } from "@airdesign/taste/testing"
import { beforeEach, describe, expect, it } from "vitest"

import { scriptLimits } from "./budget.js"
import { agent } from "./testing/kit-copy.js"

beforeEach(layOutFromDrafts)

const poster = productFormats.page.find(({ name }) => name === "poster")!.size
const wide = formats[0]!.size

type Said = { readonly code: string; readonly note: string }

async function sent(size: ProductSize, script: string) {
  const { call, made } = agent(size)
  const { deck } = await made()
  return call("execute", { deck, script: `const parent = get().slides[0]\n${script}` })
}

async function on(size: ProductSize, script: string) {
  const answer = await sent(size, script)
  expect(answer.ok, JSON.stringify(answer.fields)).toBe(true)
  const problems = (answer.fields.problems ?? []) as readonly Said[]
  const rough = problems.filter(({ code }) => code === "figure-facets" || code === "wavy-curve")
  return { rough, codes: rough.map(({ code }) => code) }
}

const plot = "{ x: 200, y: 400, w: 1200, h: 900 }"
const heads = [48, 46, 42, 35, 25, 12]
const flow = heads.map((_, at) => at / 5)
const lift = heads.map((head) => 1 - head / 50)
const slopes = heads.map((head, at) => ((heads[Math.max(at - 1, 0)]! - (heads[at + 1] ?? head)) / 50) * 2.5)

const curve = (steepness: number) =>
  flow
    .slice(1)
    .map((to, at) => {
      const [from, third] = [flow[at]!, 1 / 15]
      const leave = lift[at]! + slopes[at]! * steepness * third
      const land = lift[at + 1]! - slopes[at + 1]! * steepness * third
      return `C ${String(from + third)} ${String(leave)} ${String(to - third)} ${String(land)} ${String(to)} ${String(lift[at + 1])}`
    })
    .reduce((path, span) => `${path} ${span}`, `M 0 ${String(lift[0])}`)

const drawn = (d: string) =>
  `insert({ parent, kind: "path", name: "Curve", d: "${d}", fill: "none", stroke: "accent1", strokeWidth: 8, box: ${plot} })`

const points = heads.map((head, at) => [200 + at * 240, 1300 - head * 18])

const figure = (parts: readonly object[]) =>
  `insert({ parent, kind: "block", block: "figure", box: { x: 200, y: 200, w: 480, h: 480 }, ...${JSON.stringify({ parts, studio: { materials: [{ name: "Ice", finish: "brass" }] } })} })`

const body = (extra: object, count = 5) => {
  const sections = Array.from({ length: count }, (_, at) => {
    const z = (100 * at) / (count - 1)
    return [z, 20 + 14 * Math.sin((Math.PI * z) / 100), 16 + 10 * Math.sin((Math.PI * z) / 100)]
  })
  return { name: "Body", material: "Ice", shape: { kind: "loft", segments: 128, sections, ...extra } }
}

const bottle = (extra: object, count?: number) => figure([body(extra, count)])

describe("a curve through data on a page", () => {
  it("is named when it ripples between its points", async () => {
    const { rough, codes } = await on(poster, drawn(curve(0.4)))
    expect(codes).toEqual(["wavy-curve"])
    expect(rough[0]!.note).toContain("data: [[x,y], ...]")
  })

  it("passes when it bends one way, and when it swings on purpose", async () => {
    expect((await on(poster, drawn(curve(1)))).codes).toEqual([])
    const wave = "M 0 .5 C .1 0 .1 0 .2 .5 C .3 1 .3 1 .4 .5 C .5 0 .5 0 .6 .5 C .7 1 .7 1 .8 .5"
    expect((await on(poster, drawn(wave))).codes).toEqual([])
  })

  it("is drawn from its points with data, on a base when one is given", async () => {
    const line = { data: points, stroke: "accent1", strokeWidth: 8, name: "Curve" }
    const area = { data: points, base: 1300, fill: "accent1", name: "Area" }
    const { codes } = await on(poster, `draw(${JSON.stringify({ paths: [area, line] }).replace("{", "{parent,")})`)
    expect(codes).toEqual([])
  })

  it.each([
    [{ data: [[0, 0]] }, "x rising"],
    [
      {
        data: [
          [0, 0],
          [0, 5],
        ],
      },
      "x rising",
    ],
    [
      {
        data: [
          [5, 0],
          [0, 5],
        ],
      },
      "x rising",
    ],
    [
      {
        data: [
          [0, 0, 2],
          [5, 5, 2],
        ],
      },
      "x rising",
    ],
    [
      {
        data: [
          [0, 0],
          [5, 5],
        ],
        base: "low",
      },
      "x rising",
    ],
    [
      {
        data: [
          [0, 0],
          [5, 5],
        ],
        d: "M0 0L1 1",
      },
      "Give data with its paint",
    ],
  ])("refuses %j", async (path, said) => {
    const answer = await sent(poster, `draw(${JSON.stringify({ paths: [path] }).replace("{", "{parent,")})`)
    expect(answer.ok).toBe(false)
    expect(JSON.stringify(answer.fields)).toContain(said)
  })
})

describe("a 3D body on a page", { timeout: scriptLimits.ms }, () => {
  it("is named when straight facets show", async () => {
    const { rough, codes } = await on(poster, bottle({}))
    expect(codes).toEqual(["figure-facets"])
    expect(rough[0]!.note).toContain("smooth: true")
  })

  it.each([
    ["curved between its sections", bottle({ smooth: true })],
    ["built from many sections", bottle({}, 48)],
  ])("passes when %s", async (_, script) => {
    expect((await on(poster, script)).codes).toEqual([])
  })

  it("passes for a small knob on a large box", async () => {
    const profile = Array.from({ length: 8 }, (_, at) => [at, Math.max(0.1, 6.4 * Math.cos((at * Math.PI) / 16))])
    const parts = [
      { name: "Case", material: "Ice", shape: { kind: "box", size: [500, 300, 300] } },
      { name: "Knob", material: "Ice", at: [0, 0, 149], shape: { kind: "lathe", segments: 128, profile } },
    ]
    expect((await on(poster, figure(parts))).codes).toEqual([])
  })

  it.each([
    ["a part it cannot measure", { shape: { kind: "gear", teeth: 40, module: 8, width: 10 } }],
    ["a scaled part", { scale: [3, 3, 3], shape: { kind: "box", size: [20, 20, 20] } }],
    ["a repeated part", { repeat: { count: 4, step: [60, 0, 0] }, shape: { kind: "box", size: [20, 20, 20] } }],
  ])("says nothing beside %s", async (_, part) => {
    const parts = [body({}), { name: "Other", material: "Ice", at: [90, 0, 0], ...part }]
    expect((await on(poster, figure(parts))).codes).toEqual([])
  })

  it("says nothing about a small part beside an imported model", async () => {
    const corners = [-200, 200].flatMap((x) => [-200, 200].flatMap((y) => [0, 100].map((z) => [x, y, z])))
    const faces = [
      [1, 2, 4, 3],
      [5, 7, 8, 6],
      [1, 5, 6, 2],
      [3, 4, 8, 7],
      [1, 3, 7, 5],
      [2, 6, 8, 4],
    ]
    const obj = ["o Case", ...corners.map((at) => `v ${at.join(" ")}`), ...faces.map((of) => `f ${of.join(" ")}`)]
    const profile = Array.from({ length: 8 }, (_, at) => [at, Math.max(0.1, 6.4 * Math.cos((at * Math.PI) / 16))])
    const hub = { name: "Hub", material: "Ice", at: [0, 0, 50], shape: { kind: "lathe", segments: 128, profile } }
    const script = `const model = importModel({ data: ${JSON.stringify(btoa(obj.join("\n")))} })
insert({ parent, kind: "block", block: "figure", box: { x: 200, y: 200, w: 1600, h: 1600 }, parts: [...model.parts, ${JSON.stringify(hub)}], studio: { ...model.studio, materials: [...(model.studio?.materials ?? []), { name: "Ice", finish: "brass" }] } })`
    expect((await on(poster, script)).codes).toEqual([])
  })

  it("holds eight smooth bodies at 128 segments", async () => {
    layOutFromPrints()
    const shape = {
      kind: "loft",
      segments: 128,
      smooth: true,
      sections: [
        [0, 10, 10],
        [10, 14, 14],
        [20, 9, 9],
      ],
    }
    const parts = Array.from({ length: 8 }, (_, at) => ({
      name: `Body ${String(at)}`,
      material: "Ice",
      at: [at * 30, 0, 0],
      shape,
    }))
    expect((await on(poster, figure(parts))).codes).toEqual([])
  })
})

it("says neither on a deck", { timeout: scriptLimits.ms }, async () => {
  expect((await on(wide, drawn(curve(0.4)))).codes).toEqual([])
  expect((await on(wide, bottle({}))).codes).toEqual([])
})
