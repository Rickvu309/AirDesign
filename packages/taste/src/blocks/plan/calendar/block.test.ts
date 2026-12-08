import { expect, it } from "vitest"
import { block, formats, styles } from "../../../index.js"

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

it("preserves the full name in a date-keyed note and offers a week view for crowding", () => {
  const date = "2027-09-10"
  const event = { name: "Annual volunteer orientation", short: "Volunteer day", date, time: "10 am" }
  const events = [event, { name: "Story hour", date }, { name: "Book swap", date }]
  expect(draw({ events: [event] })).toContain("10 Sep · Volunteer day (Annual volunteer orientation)")
  expect(() => draw({ events })).toThrow(
    expect.objectContaining({ field: "events", message: expect.stringContaining("week view") }),
  )
  expect(draw({ events, weekOf: date })).toContain("6 September 2027 – 12 September 2027")
})

it("keeps every event in the default sample attached to a date", () => {
  const result = draw({})
  expect(result).not.toContain("Date to confirm")
  expect(result).toContain('"chars":"11–13 Sep · Book drive"')
})
