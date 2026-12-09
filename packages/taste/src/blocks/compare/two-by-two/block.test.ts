import { describe, expect, it } from "vitest"

import { block, formats, styles } from "../../../index.js"
import { drawnBlock as drawn } from "../../../testing/drawn-block.js"
import { variablesOf } from "../../../variables/index.js"

const name = "two-by-two"
const deck = { theme: styles.find(({ id }) => id === "consulting")!.theme, size: formats[0]!.size }
const looks = formats.flatMap(({ name: format, size }) =>
  styles.map(({ id, theme }) => [`${format}/${id}`, theme, size] as const),
)

const hours = {
  yAxis: "Technical automation potential, % of 2024 work hours",
  xAxis: "Capabilities the work requires",
  yHigh: "Not automatable",
  yLow: "Automatable",
  xLow: "Non-physical capabilities only",
  xHigh: "Physical and non-physical capabilities",
  quadrants: [
    { action: "People", members: "12%", value: "12" },
    { action: "People", members: "34%", value: "34" },
    { action: "Agents", members: "41%", value: "41" },
    { action: "Robots", members: "13%", value: "13" },
  ],
  focus: "Agents",
}

const pools = {
  yAxis: "Potential for AI to automate a task",
  xAxis: "Potential for AI to penetrate the workflow",
  yHigh: "AI replaces human",
  yLow: "AI assists human",
  xLow: "Low AI penetration",
  xHigh: "High AI penetration",
  parts: "SaaS, AI",
  quadrants: [
    { action: "Gold mines", members: "", value: "100", share: "67" },
    { action: "Battlegrounds", members: "", value: "70", share: "95" },
    { action: "Core strongholds", members: "", value: "45", share: "12" },
    { action: "Open doors", members: "", value: "5", share: "100" },
  ],
  focus: "",
}

type Box = { readonly x: number; readonly y: number; readonly w: number; readonly h: number }
const area = ({ w, h }: Box) => w * h

describe("two-by-two with axis ends and a value in each quadrant", () => {
  it.each(looks)("draws both briefs without a problem across the body on %s", (_, theme, size) => {
    const body = { w: Number(variablesOf(theme, size)["layout.region.body.w"]) }
    for (const props of [hours, pools, { ...pools, mark: "column" }])
      expect(drawn(name, props, theme, size, body).problems).toEqual([])
  })

  it.each(looks.filter(([look]) => look.startsWith("wide/")))(
    "draws both briefs without a problem in its own box on %s",
    (_, theme, size) => {
      for (const props of [hours, pools]) expect(drawn(name, props, theme, size).problems).toEqual([])
    },
  )

  it("draws each value as an area in proportion, the four meeting at the centre", () => {
    const { named } = drawn(name, hours, deck.theme, deck.size)
    const corner = (at: string): Box => named(`${at} value`)
    const [topLeft, topRight, bottomLeft, bottomRight] = [
      corner("Top left"),
      corner("Top right"),
      corner("Bottom left"),
      corner("Bottom right"),
    ]
    const values = [12, 34, 41, 13]
    const areas = [topLeft, topRight, bottomLeft, bottomRight].map((box) => area(box))
    areas.forEach((each, at) => expect(each / areas[2]!).toBeCloseTo(values[at]! / 41, 1))
    expect(topLeft.x + topLeft.w).toBeCloseTo(bottomLeft.x + bottomLeft.w, 3)
    expect(topRight.x).toBeCloseTo(bottomRight.x, 3)
    expect(topLeft.y + topLeft.h).toBeCloseTo(topRight.y + topRight.h, 3)
    expect(bottomLeft.y).toBeCloseTo(bottomRight.y, 3)
    expect(topRight.x - (topLeft.x + topLeft.w)).toBeLessThan(topLeft.w)
  })

  it("colours each value by its quadrant's action and keys the actions", () => {
    const { named } = drawn(name, hours, deck.theme, deck.size)
    for (const action of ["People", "Agents", "Robots"]) expect(named(`Key: ${action}`)).toBeDefined()
    expect(named("Key: People 2")).toBeUndefined()
  })

  it("names the rows and columns at the ends of each axis", () => {
    const { named } = drawn(name, hours, deck.theme, deck.size)
    expect(named("Y high").y).toBeLessThan(named("Y low").y)
    expect(named("X low").x).toBeLessThan(named("X high").x)
    expect(named("Y high").x + named("Y high").w).toBeLessThanOrEqual(named("Quadrants").x)
  })

  it("stands each value as a column on its quadrant's base when mark is column, its height the value", () => {
    const { named, problems } = drawn(name, { ...pools, mark: "column" }, deck.theme, deck.size)
    expect(problems).toEqual([])
    const corner = (at: string): Box => named(`${at} value`)
    const [goldMines, battlegrounds, strongholds, openDoors] = [
      corner("Top left"),
      corner("Top right"),
      corner("Bottom left"),
      corner("Bottom right"),
    ]
    expect(battlegrounds.h / goldMines.h).toBeCloseTo(0.7, 1)
    expect(strongholds.h / goldMines.h).toBeCloseTo(0.45, 1)
    expect(openDoors.h / goldMines.h).toBeCloseTo(0.05, 1)
    expect(goldMines.y + goldMines.h).toBeCloseTo(battlegrounds.y + battlegrounds.h, 3)
    expect(strongholds.y + strongholds.h).toBeCloseTo(openDoors.y + openDoors.h, 3)
    expect(goldMines.w).toBeCloseTo(openDoors.w, 3)
  })

  it("takes value and share as numbers, the way an agent sends them", () => {
    const numbers = {
      ...pools,
      mark: "column",
      quadrants: pools.quadrants.map((each) => ({ ...each, value: Number(each.value), share: Number(each.share) })),
    }
    const { named } = drawn(name, numbers, deck.theme, deck.size)
    expect(named("Top right value").h / named("Top left value").h).toBeCloseTo(0.7, 1)
  })

  it("keeps the column the full height of its quadrant when the names are long", () => {
    const long = {
      ...pools,
      mark: "column",
      quadrants: pools.quadrants.map((each, at) => ({
        ...each,
        action: [
          "AI outshines SaaS: gold mines",
          "AI cannibalizes SaaS: battlegrounds",
          "AI enhances SaaS: core strongholds",
          "Spending compresses: open doors",
        ][at]!,
      })),
    }
    const { named, problems } = drawn(name, long, deck.theme, deck.size)
    expect(problems).toEqual([])
    expect(named("Top left value").h).toBeGreaterThan(named("Top left").h / 2)
  })

  it("splits each area by its share and keys the two parts", () => {
    const { named } = drawn(name, pools, deck.theme, deck.size)
    const upper = named("Top left upper")
    const lower = named("Top left lower")
    expect(upper.y).toBeLessThan(lower.y)
    expect(upper.h / (upper.h + lower.h)).toBeCloseTo(0.67, 2)
    expect(named("Key: SaaS")).toBeDefined()
    expect(named("Key: AI")).toBeDefined()
  })

  const refused = (props: object) => () => block(name, props, deck)
  const with3 = hours.quadrants.map((each, at) => (at === 3 ? { action: each.action, members: each.members } : each))
  it.each([
    ["a value on three quadrants", { ...hours, quadrants: with3 }, /give all four quadrants a value/],
    ["a share with no parts named", { ...pools, parts: "" }, /name the lower and upper part/],
    [
      "a share above 100",
      { ...pools, quadrants: pools.quadrants.map((each) => ({ ...each, share: "120" })) },
      /0 to 100/,
    ],
    [
      "a share with no value",
      { ...pools, quadrants: pools.quadrants.map(({ action, members, share }) => ({ action, members, share })) },
      /give every quadrant its value/,
    ],
  ])("refuses %s, naming the fix", (_, props, note) => {
    expect(refused(props)).toThrow(note)
  })
})
