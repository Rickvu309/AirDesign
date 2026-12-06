import * as doom from "@airdesign/doom"
import { assert, expect, it } from "vitest"
import { criticalPath as definition } from "./blocks/critical-path.js"
import { block, formats, styles } from "./index.js"
import { layersOf } from "./testing/layers.js"
import { criticalPath } from "./testing/measures/critical-path.js"

const theme = styles[0]!.theme
const format = formats[1]!
const deck = { theme, size: format.size }

const tasks = [
  { id: "A", name: "Inspect site", days: "4", after: "" },
  { id: "B", name: "Inspect wiring", days: "4", after: "" },
]

it("measures the drawn driving tasks and labels the finish", () => {
  const layers = layersOf("critical-path", theme, format)
  expect(criticalPath["critical-path-tasks"](layers)).toEqual([6])
  expect(criticalPath["critical-path-critical-share"](layers)).toEqual([(4 / 6) * 100])
  expect(layers.find(({ name }) => name === "Finish")?.chars).toBe("Finish\nPlant ready for service\n24\u00a0days")
  expect(layers.find(({ name }) => name === "Schedule basis")?.chars).toContain("Working days")
})

it("draws the stated finding as the heading", () => {
  const { doom: fold } = doom.doomFromTree({
    ...deck,
    slides: [{ children: [block("critical-path", { heading: "Wiring sets the finish" }, deck)] }],
  })
  const heading = [...fold.nodes.values()].find((each) => doom.propOf(each, "name") === "Heading")
  expect(doom.propOf(heading, "text")?.chars).toBe("Wiring sets the finish")
})

it.each(styles)("keeps the driving route straight into the narrower finish in $name", ({ theme }) => {
  const layers = layersOf("critical-path", theme, formats[0]!)
  const finish = layers.find(({ name }) => name === "Finish")
  const finalTask = layers.find(({ name }) => name === "Task: F1")
  const drivingTask = layers.find(({ name }) => name === "Task: D1")
  assert(finish && finalTask && drivingTask)
  expect(finalTask.box.y).toBeCloseTo(drivingTask.box.y)
  expect(finalTask.box.h).toBe(drivingTask.box.h)
  expect(finish.box.y + finish.box.h / 2).toBeCloseTo(finalTask.box.y + finalTask.box.h / 2)
  expect(finish.box.w).toBeLessThan(finalTask.box.w)
  expect(finish.box.x - finalTask.box.x - finalTask.box.w).toBeGreaterThanOrEqual(30)
})

it("uses the driving task's fill and border in the key", () => {
  const { doom: fold } = doom.doomFromTree({
    ...deck,
    slides: [{ children: [block("critical-path", {}, deck)] }],
  })
  const named = (name: string) => [...fold.nodes.values()].find((each) => doom.propOf(each, "name") === name)
  const task = named("Task: A1")
  const key = named("Key: Critical path swatch")
  expect(key).toBeDefined()
  for (const property of ["fills", "strokes", "stroke"] as const)
    expect(doom.propOf(key, property)).toEqual(doom.propOf(task, property))
})

it("marks both co-critical tasks at a shared finish", () => {
  const diagram = block("critical-path", { tasks }, deck)
  expect(JSON.stringify(diagram)).toContain("4\u00a0days")
  const network = diagram.children?.find(({ name }) => name === "Task network")
  expect(
    network?.children?.filter(
      ({ name, props }) => name?.startsWith("Task: ") && typeof props === "object" && props.strokes?.length,
    ),
  ).toHaveLength(2)
})

it("gives three predecessors distinct arrowheads at their common task", () => {
  const withShortcut = definition.props.tasks.default.map((task) =>
    task.id === "F1" ? { ...task, after: "D1, E1, A1" } : task,
  )
  const grown = doom.doomFromTree({
    ...deck,
    slides: [{ children: [block("critical-path", { tasks: withShortcut }, deck)] }],
  })
  const [root] = doom.resolveSlide(grown.doom, grown.slides[0]!, doom.measureWith({}))
  const links = root?.children.flatMap((child) => child.children) ?? []
  const landings = links.flatMap(({ id, box, geometry }) => {
    const name = doom.propOf(grown.doom.nodes.get(id as doom.NodeId), "name")
    return name?.endsWith(" → Task: F1") && geometry?.kind === "line" ? [box.y + geometry.to.y] : []
  })
  expect(landings).toHaveLength(3)
  expect(new Set(landings).size).toBe(3)
})

it.each([
  [{ ...tasks[0]!, days: "" }, /duration/],
  [{ ...tasks[0]!, after: "C" }, /predecessor/],
  [{ ...tasks[0]!, after: "B" }, /cycle/],
])("refuses incomplete or circular task inputs", (task, message) => {
  expect(() => block("critical-path", { tasks: [task, { ...tasks[1]!, after: "A" }] }, deck)).toThrow(message)
})

it("requires a shared work calendar", () => {
  expect(() => block("critical-path", { tasks, calendar: "" }, deck)).toThrow(/calendar/)
})

it("draws twelve tasks in six ranks on wide and gives 4:3 split advice", () => {
  const names = ["Inspect site", "Check plans", "Order parts", "Fit panels", "Test circuits", "Commission plant"]
  const tasks = ["A", "B"].flatMap((route) =>
    names.map((name, at) => ({
      id: `${route}${at + 1}`,
      name,
      days: "2",
      after: at === 0 ? "" : `${route}${at}`,
    })),
  )
  expect(() =>
    block("critical-path", { tasks }, { theme, size: formats[0]!.size, room: { w: 1544, h: 600 } }),
  ).not.toThrow()
  expect(() => block("critical-path", { tasks }, deck)).toThrow(/six ranks need a wide slide/i)
})

it("names a near-critical float threshold and keeps the critical total", () => {
  const diagram = JSON.stringify(block("critical-path", { near: 4 }, deck))
  expect(diagram).toContain("24\u00a0days")
  expect(diagram).toContain("Up to 4\u00a0days of float")
  expect(diagram).toContain('"dash":"dash"')
})

it("keeps three routes of unequal length clear at the 4:3 finish", () => {
  const names = ["Inspect site", "Check plans", "Order parts", "Fit panels", "Commissioning"]
  const tasks = ["A", "B", "C"].flatMap((route, index) =>
    names.slice(0, names.length - index).map((name, at) => ({
      id: `${route}${at + 1}`,
      name,
      days: "2",
      after: at === 0 ? "" : `${route}${at}`,
    })),
  )
  expect(tasks).toHaveLength(12)
  expect(() => block("critical-path", { tasks }, { ...deck, room: { w: 1248, h: 600 } })).not.toThrow()
})
