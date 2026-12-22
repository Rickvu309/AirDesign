import { expect, it } from "vitest"
import { notedDraw } from "../../../testing/noted-draw.js"

const traced = (columns: number, size: string) => {
  const names = Array.from({ length: columns }, (_, at) => String(at + 1))
  const links = names.slice(1).map((at) => ({
    from: `Part ${String(Number(at) - 1)}`,
    to: `Part ${at}`,
    over: "HTTPS",
  }))
  return {
    size,
    scope: "container",
    links,
    parts: names.map((at) => ({
      name: `Part ${at}`,
      layer: `Zone ${at}`,
      type: "Container",
      technology: "Go",
      does: "Does work",
    })),
    zones: names.map((at) => ({ name: `Zone ${at}`, icon: "" })),
    steps: links.map(({ from, to }) => ({ from, to, does: "Call it" })),
  }
}

it("draws a poster of more zones than read well, with a note", () => {
  expect(notedDraw("dynamic-view", {}).notes).toEqual([])
  const poster = notedDraw("dynamic-view", traced(6, "poster"))
  expect(poster).toMatchObject({ refused: undefined, problems: [] })
  expect(poster.notes.map(({ field }) => field)).toEqual(["zones", "elements"])
})

it("notes more zones than a slide reads well with, and refuses the width it lacks", () => {
  const slide = notedDraw("dynamic-view", traced(6, "slide"))
  expect(slide.notes[0]!.note).toContain("6 zones are more than the 4")
  expect(slide.refused).toMatch(/^box: .*px of width/)
})

const base = traced(3, "slide")

it("notes measured times and draws them", () => {
  const steps = base.steps.map((step) => ({ ...step, does: "Reply in 20 ms" }))
  const timed = notedDraw("dynamic-view", { ...base, steps })
  expect(timed).toMatchObject({ refused: undefined, problems: [] })
  expect(timed.notes).toEqual([{ field: "steps", code: "block-form", note: expect.stringContaining("request-path") }])
})

it("notes more steps than read well, and refuses what cannot fit", () => {
  const long = notedDraw("dynamic-view", { ...base, steps: Array.from({ length: 5 }, () => base.steps).flat() })
  expect(long.notes[0]).toMatchObject({ field: "steps", note: expect.stringContaining("10 steps") })
  expect(long.refused).toMatch(/^box: /)
})
