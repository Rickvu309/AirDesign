import { doomFromTree, slidesOf } from "@airdesign/doom"
import { expect, it } from "vitest"

import { settingNames } from "./families/backdrops/index.js"
import { buildNames } from "./families/manga/index.js"
import { guides } from "./index.js"
import { soundProblems } from "./sound-problems.js"
import { styles } from "./variables/index.js"

const theme = styles.find((style) => style.id === "consulting")!.theme
const markdown = guides().find((each) => each.name === "manga")?.markdown ?? ""
const step = (word: string) => markdown.split("\n").find((line) => line.includes(`**${word}**`)) ?? ""
const script = /```[a-z]*\n([\s\S]*?)```/.exec(markdown)?.[1] ?? ""

it("names every backdrop setting where the agent places one", () => {
  const named = step("Place")
  for (const name of settingNames.filter((each) => each !== "none"))
    expect(named, name).toMatch(new RegExp(`\\b${name}\\b`))
})

it("names every build where the agent casts a person", () => {
  for (const name of buildNames) expect(step("Cast"), name).toMatch(new RegExp(`\\b${name}\\b`))
})

it("sends the agent to shapes before it draws an object, animal or machine by hand", () => {
  expect(step("Place")).toContain("shapes({query})")
  expect(step("Place")).toMatch(/by hand/)
})

it("casts an elderly person holding a prop in the page to adapt", () => {
  expect(script).toMatch(/build: "elderly"/)
  expect(script).toMatch(/holding: \{ (right|left): "[a-z-]+" \}/)
})

type Box = { readonly x: number; readonly y: number; readonly w: number; readonly h: number }
type Fractions = readonly [x: number, y: number, w: number, h: number]
type Panel = Box & { readonly frame: number; readonly d: string }
type Helpers = {
  readonly page: (rows: readonly object[]) => readonly Panel[]
  readonly part: (p: Panel, ...box: Fractions) => Box
}

const helpers = (): Helpers => {
  let made = 0
  const insert = () => ++made
  const body = script.replace(/^\(\{ slide[\s\S]*$/m, "")
  return new Function("insert", "variables", "draw", `${body}\nreturn { page, part };`)(
    insert,
    () => {},
    () => {},
  )
}

const outline = (p: Panel) => {
  const values = (p.d.match(/-?[\d.]+(?:e-?\d+)?/gi) ?? []).map(Number)
  return Array.from(
    { length: values.length / 2 },
    (_, at) => [values[at * 2]! * p.w, values[at * 2 + 1]! * p.h] as const,
  )
}

const holds = (p: Panel, x: number, y: number) =>
  outline(p).every(([ax, ay], at, all) => {
    const [bx, by] = all[(at + 1) % all.length]!
    return (bx - ax) * (y - ay) - (by - ay) * (x - ax) >= -1e-6
  })

const slanted = [
  { share: 3, w: [1] },
  { share: 4, w: [3, 2], slant: 24 },
  { share: 4, w: [3, 2], slant: -30 },
]

it("keeps every part box inside its slanted panel's outline", () => {
  const { page, part } = helpers()
  for (const p of page(slanted))
    for (const x of [0.01, 0.04, 0.3, 0.6])
      for (const y of [0, 0.06, 0.5])
        for (const [w, h] of [
          [0.3, 0.3],
          [0.38, 0.5],
        ] as const) {
          const box = part(p, x, y, w, h)
          for (const [cx, cy] of [
            [box.x, box.y],
            [box.x + box.w, box.y],
            [box.x + box.w, box.y + box.h],
            [box.x, box.y + box.h],
          ])
            expect(holds(p, cx!, cy!), JSON.stringify({ x, y, w, h, box })).toBe(true)
        }
})

it("leaves boxes in straight panels and full-panel art as they were", () => {
  const { page, part } = helpers()
  const [straight, slantedPanel] = page(slanted)
  for (const box of [
    [0.04, 0.06, 0.3, 0.3],
    [0.15, 0.6, 0.3, 0.25],
    [0, 0, 1, 1],
  ] satisfies Fractions[])
    expect(part(straight!, ...box)).toEqual({
      x: straight!.w * box[0],
      y: straight!.h * box[1],
      w: straight!.w * box[2],
      h: straight!.h * box[3],
    })
  expect(part(slantedPanel!, 0, 0, 1, 1)).toEqual({ x: 0, y: 0, w: slantedPanel!.w, h: slantedPanel!.h })
})

it("keeps the showcase's sound effects in the slanted row whole", () => {
  const { page, part } = helpers()
  const p2 = page([
    { share: 3, w: [1] },
    { share: 4, w: [3, 2], slant: 24 },
    { share: 4, w: [3, 2] },
  ])[1]!
  const place = (box: Box) => ({ ...box, rotation: 0, flipH: false, flipV: false })
  for (const [label, box] of [
    ["XOẠT!", [0.04, 0.06, 0.3, 0.3]],
    ["TẠCH TẠCH", [0.04, 0.06, 0.36, 0.3]],
  ] satisfies [string, Fractions][]) {
    const { doom: fold } = doomFromTree({
      theme,
      slides: [
        {
          children: [
            {
              type: "frame" as const,
              name: "Panel 2",
              props: { box: place({ x: 0, y: 0, w: p2.w, h: p2.h }), clip: true },
              children: [
                {
                  type: "shape" as const,
                  name: "Mask",
                  props: {
                    box: place({ x: 0, y: 0, w: p2.w, h: p2.h }),
                    geometry: { kind: "path" as const, d: p2.d },
                    mask: true,
                  },
                },
                {
                  type: "frame" as const,
                  name: "Sound effect",
                  props: { box: place(part(p2, ...box)), origin: { block: "sound-effect", props: { text: label } } },
                },
              ],
            },
          ],
        },
      ],
    })
    expect(
      soundProblems(
        fold,
        slidesOf(fold).map(({ id }) => id),
      ),
      label,
    ).toEqual([])
  }
})
