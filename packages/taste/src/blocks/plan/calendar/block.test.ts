import { expect, it } from "vitest"
import { block, formats, styles } from "../../../index.js"
import { drawn } from "../../../testing/drawn-chart.js"
import { drawnNotes } from "../../../testing/drawn-notes.js"

const context = { theme: styles[0]!.theme, size: formats[0]!.size }
const draw = (props: object) => JSON.stringify(block("calendar", props, context))

it("rotates weekdays, flags both sides of a week boundary and writes the interval once", () => {
  const result = draw({
    month: "2027-05",
    weekStarts: "Sunday",
    events: [{ name: "Book fair", date: "2027-05-08", end: "2027-05-09" }, { name: "Photo day" }],
  })
  expect(result.indexOf("Weekday: Sun")).toBeLessThan(result.indexOf("Weekday: Mon"))
  expect(result).toContain("2027-05-08: Book fair")
  expect(result).toContain("2027-05-09: Book fair")
  expect(result.match(/8–9 May/g)).toHaveLength(1)
  expect(result).toContain("Date to confirm")
})

it("refuses an event outside the month by name and points to another view", () => {
  expect(() => draw({ month: "2027-05", events: [{ name: "Book fair", date: "2027-06-01" }] })).toThrow(
    expect.objectContaining({ field: "events", message: expect.stringContaining("week view") }),
  )
})

it("fits six calendar rows and two short entries on a day at minimum width", () => {
  const tree = block(
    "calendar",
    {
      month: "2027-05",
      events: [
        { name: "Book drop", date: "2027-05-08" },
        { name: "Shelf setup", date: "2027-05-08" },
      ],
    },
    { ...context, room: { w: 1196, h: 676 } },
  )
  expect(JSON.stringify(tree).match(/"name":"Day slot: /g)).toHaveLength(42)
  expect(JSON.stringify(tree)).not.toContain("Date: 2027-04-30")
})

it("preserves the full name in a date-keyed note and notes a crowded day, offering a week view", () => {
  const date = "2027-09-10"
  const event = { name: "Annual volunteer orientation", short: "Volunteer day", date, time: "10 am" }
  const events = [event, { name: "Story hour", date }, { name: "Book swap", date }]
  expect(draw({ events: [event] })).toContain("10 Sep: Volunteer day (Annual volunteer orientation)")
  expect(drawnNotes("calendar", { events, focus: "" })).toMatchObject({
    notes: [{ field: "events", code: "block-count", note: expect.stringContaining("2027-09-10 takes 4 lines") }],
    problems: [],
  })
  expect(draw({ events, weekOf: date })).toContain("6 September 2027 to 12 September 2027")
})

it("keeps every event in the default sample attached to a date", () => {
  const result = draw({})
  expect(result).not.toContain("Date to confirm")
  expect(result).toContain('"chars":"11–13 Sep: Book drive"')
})

it("gives the week of a crowded day a taller row, tightens the quiet weeks and refuses a day no slide can hold", () => {
  const crowded = (count: number) => ({
    events: Array.from({ length: count }, (_, at) => ({ name: `Visit ${String(at + 1)}`, date: "2027-09-15" })),
    focus: "",
  })
  const slotOf = (count: number, day: string) => drawn("calendar", crowded(count)).at(`Day slot: ${day}`).h
  expect(slotOf(3, "2027-09-15")).toBeGreaterThan(slotOf(2, "2027-09-15"))
  expect(slotOf(3, "2027-09-22")).toBeLessThan(slotOf(2, "2027-09-22"))
  expect(drawnNotes("calendar", crowded(6)).problems).toEqual([])
  expect(() => draw(crowded(8))).toThrow(expect.objectContaining({ field: "box" }))
})
