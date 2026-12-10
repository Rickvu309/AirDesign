import fc from "fast-check"
import { expect, it } from "vitest"

import { caseOf, defaultPropSets, drawingOf, kitBlocks, printedNumber, type Drawing } from "./testing/truth.js"

const splitScales: Readonly<Record<string, { readonly fault: string; readonly props: object }>> = {
  butterfly: {
    fault:
      "each row's half is its own plot, so a row whose value label outgrows the value room shrinks onto a scale of its own",
    props: {
      groups: ["Women", "Men"],
      rows: [
        ["0–19", [12_500_000, 13_100_000]],
        ["20–39", [875_000, 910_000]],
        ["40–59", [940_000, 905_000]],
      ],
    },
  },
  "ranked-list": {
    fault:
      "each row is its own plot, so a row whose value label outgrows the row's room shrinks onto a scale of its own",
    props: {
      rows: [
        ["London", 824_482_643],
        ["Paris", 2_190_172_546],
        ["Berlin", 215_592_191],
        ["Madrid", 1_087_103_147],
        ["Milan", 293_689_320],
        ["Amsterdam", 137_658_794],
        ["Stockholm", 184_466_019],
        ["Warsaw", 152_912_621],
        ["Brussels", 262_135_922],
        ["Copenhagen", 114_077_670],
      ],
    },
  },
}

const countedFromFloor: Readonly<Record<string, string>> = {
  waterfall: "a total marked by an axis break starts at the broken axis's floor",
  line: "a zoomed axis starts at its marked floor",
}

type Held = { readonly name: string; readonly length: number; readonly lo: number; readonly hi: number }

function heldMarks(block: string, drawing: Drawing): ReadonlyMap<string, readonly Held[]> {
  const groups = new Map<string, Held[]>()
  for (const mark of drawing.marks) {
    const printed = mark.printed === undefined ? undefined : printedNumber(mark.printed)
    if (printed === undefined) continue
    const floored = block in countedFromFloor && mark.floor !== 0 && mark.from === mark.floor
    const [lo, hi] = floored ? [printed.lo - mark.floor, printed.hi - mark.floor] : [printed.lo, printed.hi]
    const size = lo >= 0 ? [lo, hi] : hi <= 0 ? [-hi, -lo] : [0, Math.max(-lo, hi)]
    const held = { name: mark.name, length: mark.length, lo: size[0]!, hi: size[1]! }
    const ownUnits = mark.span >= held.lo - 1e-9 && mark.span <= held.hi + 1e-9
    const shared = ownUnits && !(block in splitScales)
    for (const group of [`frame ${mark.frame} ${mark.axis}`, ...(shared ? [`scale ${mark.scale}`] : [])])
      groups.set(group, [...(groups.get(group) ?? []), held])
  }
  return new Map([...groups].filter(([, held]) => held.length >= 2))
}

function outOfProportion(held: readonly Held[]) {
  const most = Math.min(...held.flatMap(({ length, lo }) => (lo > 0 ? [(length + 0.5) / lo] : [])))
  const least = Math.max(...held.map(({ length, hi }) => (length - 0.5) / hi))
  return least > most * (1 + 1e-9)
    ? held.map(({ name, length, lo, hi }) => `${name}: ${length.toFixed(1)} px for ${lo}..${hi}`)
    : undefined
}

const names = kitBlocks()
const covered = names.filter((name) =>
  defaultPropSets(name).some((props) => {
    const drawing = drawingOf(name, props)
    return drawing !== undefined && heldMarks(name, drawing).size > 0
  }),
)

it("holds every kit block that draws a mark beside its printed value", () => {
  console.info(
    `marks-follow-values covers ${String(covered.length)} of ${String(names.length)} blocks: ${covered.join(", ")}`,
  )
  expect(covered.length).toBeGreaterThanOrEqual(12)
})

it("draws every mark at a length proportional to the value it prints, on one scale per plot", () => {
  fc.assert(
    fc.property(caseOf(covered), ({ block, props, width }) => {
      const drawing = drawingOf(block, props, width === undefined ? {} : { w: width })
      if (drawing === undefined) return
      for (const held of heldMarks(block, drawing).values())
        expect(
          outOfProportion(held),
          `${block} at ${String(drawing.size.w)} x ${String(drawing.size.h)}`,
        ).toBeUndefined()
    }),
    { numRuns: 40 },
  )
})

it.each(Object.entries(splitScales))(
  "still holds %s's rows to one scale only within each row, a known failure: fix it, then remove its entry",
  (block, { fault, props }) => {
    const drawing = drawingOf(block, props)!
    const rows = new Map<string, Held[]>()
    for (const mark of drawing.marks) {
      const printed = printedNumber(mark.printed ?? "")
      if (printed !== undefined)
        rows.set(mark.scale, [...(rows.get(mark.scale) ?? []), { name: mark.name, length: mark.length, ...printed }])
    }
    expect(
      [...rows.values()].some((held) => outOfProportion(held) !== undefined),
      fault,
    ).toBe(true)
  },
)

it("anchors every point value a line prints at its own point, with values key and all", () => {
  const all = drawingOf("line", { ...defaultPropSets("line")[0], values: "all" })
  expect(all?.anchors.filter(({ name }) => name.startsWith("Point value: ")).length).toBeGreaterThan(3)
  fc.assert(
    fc.property(caseOf(["line"]), fc.constantFrom("key", "all"), ({ props, width }, values) => {
      const drawing = drawingOf("line", { ...props, values }, width === undefined ? {} : { w: width })
      for (const { name, printed, x, y } of drawing?.anchors ?? []) {
        if (!name.startsWith("Point value: ")) continue
        const read = printedNumber(printed)!
        expect(Number(name.slice(name.lastIndexOf(" ") + 1)) - 1, name).toBe(x)
        expect(y >= read.lo - 1e-9 && y <= read.hi + 1e-9, `${name} prints "${printed}" at ${String(y)}`).toBe(true)
      }
    }),
    { numRuns: 40 },
  )
})
