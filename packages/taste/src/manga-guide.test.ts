import { doomFromTree, slidesOf } from "@airdesign/doom"
import { expect, it } from "vitest"

import { settingNames } from "./families/backdrops/index.js"
import { buildNames } from "./families/manga/index.js"
import { guides } from "./index.js"
import { soundProblems } from "./sound-problems.js"
import { styles } from "./variables/index.js"

const theme = styles.find((style) => style.id === "consulting")!.theme
const markdown = guides("deck").find((each) => each.name === "manga")?.markdown ?? ""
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

it("reads English and Vietnamese words left to right and keeps right to left for Japanese-style pages", () => {
  expect(step("Lay out")).toMatch(
    /"ltr"` when the words are English or Vietnamese, `"rtl"` only for a Japanese-style page/,
  )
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
type Panel = Box & { readonly frame: number; readonly d: string; readonly beat?: string }
type Helpers = {
  readonly page: (plan: readonly object[], dir?: string) => readonly Panel[]
  readonly part: (p: Panel, ...box: Fractions) => Box
}

const boxes: (Box | undefined)[] = []
const helpers = (): Helpers => {
  let made = 0
  const insert = () => ++made
  const body = script.replace(/^\(\{ slide[\s\S]*$/m, "")
  return new Function("insert", "variables", "draw", `${body}\nreturn { page, part };`)(
    (props: { box?: Box }) => (boxes.push(props.box), insert()),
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
  for (const p of page(slanted, "rtl"))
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
  const [straight, slantedPanel] = page(slanted, "rtl")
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

it("keeps sound effects in a slanted row whole", () => {
  const { page, part } = helpers()
  const p2 = page(
    [
      { share: 3, w: [1] },
      { share: 4, w: [3, 2], slant: 24 },
      { share: 4, w: [3, 2] },
    ],
    "rtl",
  )[1]!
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

const sides = (p: Panel) => outline(p).map(([x]) => x)
const plan = [{ beat: "establish" }, { beat: "talk", n: 2 }, { beat: "action", n: 2 }, { beat: "reveal", size: "big" }]

it("refuses a page with no reading direction", () => {
  const { page } = helpers()
  expect(() => page(plan)).toThrow(/rtl.*ltr/)
  expect(() => page(plan, "down")).toThrow(/rtl.*ltr/)
})

it("sizes panels by their beat", () => {
  const { page } = helpers()
  const panels = page(plan, "ltr")
  expect(panels.map((p) => p.beat)).toEqual(["establish", "talk", "talk", "action", "action", "reveal"])
  const [establish, talk, , action, , reveal] = panels
  expect(establish!.w).toBeGreaterThan(700)
  expect(Math.max(...panels.map((p) => p.w * p.h))).toBe(reveal!.w * reveal!.h)
  expect(reveal!.h).toBeGreaterThan(establish!.h * 1.5)
  expect(new Set(sides(talk!).map(Math.round)).size).toBe(2)
  expect(new Set(sides(action!).map(Math.round)).size).toBeGreaterThan(2)
})

const frames = (rows: readonly object[], dir: string) => {
  const { page } = helpers()
  const before = boxes.length
  page(rows, dir)
  return boxes.slice(before).filter((_, at) => at % 2 === 0) as Box[]
}

it("reads a row right to left or left to right as named", () => {
  const [, rtlFirst, rtlSecond] = frames(plan, "rtl")
  expect(rtlFirst!.x).toBeGreaterThan(rtlSecond!.x)
  const [, ltrFirst, ltrSecond] = frames(plan, "ltr")
  expect(ltrFirst!.x).toBeLessThan(ltrSecond!.x)
})

it("sets an inset panel inside the corner its reading ends at", () => {
  const { page } = helpers()
  for (const dir of ["rtl", "ltr"]) {
    expect(page([...plan, { beat: "inset" }], dir).at(-1)!.beat, dir).toBe("inset")
    const [host, inset] = frames([...plan, { beat: "inset" }], dir).slice(-2) as [Box, Box]
    expect(inset.x, dir).toBeGreaterThan(host.x)
    expect(inset.x + inset.w, dir).toBeLessThan(host.x + host.w)
    expect(inset.y + inset.h, dir).toBeLessThan(host.y + host.h)
    expect(inset.y + inset.h / 2, dir).toBeGreaterThan(host.y + host.h / 2)
    expect(inset.w * inset.h, dir).toBeLessThan((host.w * host.h) / 2)
    expect(inset.x + inset.w / 2 < host.x + host.w / 2, dir).toBe(dir === "rtl")
  }
})

it("lays out the page to adapt with beats and a named direction", () => {
  expect(step("Lay out")).toMatch(/establish.*talk.*action.*reveal.*inset/s)
  expect(script).toMatch(/page\(\[\{ beat: "establish"/)
  expect(script).toMatch(/\], "(rtl|ltr)"\)/)
})

const colour =
  /```[a-z]*\n([\s\S]*?)```/.exec(guides("deck").find((each) => each.name === "manga-colour")?.markdown ?? "")?.[1] ??
  ""

it("passes the scene's one colour script to every backdrop, character and sound in the colour page", () => {
  const blocks = [...colour.matchAll(/^(?:add|over)\(p\d, "(backdrop|character|sound-effect)".*$/gm)]
  expect(blocks.length).toBeGreaterThan(5)
  for (const [line] of blocks) expect(line).toMatch(/\blight\b/)
  expect(colour).toMatch(/const say = .*\{ text, style, light,/)
})

it("shows a close-up, a locked effect, a scene sound, a dark or caption balloon and a status window in the colour page", () => {
  expect(colour).toMatch(/shot: "(eyes|mouth)"/)
  expect(colour).toMatch(/holding: \{ right: "katana" \}.*fx: \[[^\]]*"slash"/)
  expect(colour).toMatch(/"sound-effect".*fill: "scene"/)
  expect(colour).toMatch(/"(dark|caption)"\);/)
  expect(colour).toMatch(/"status-window"/)
})
