import { BlockPropertyError, blockRules, names, text } from "../block-props.js"
import { defineBlock } from "./definition.js"

const rules = blockRules({ fewest: 3, most: 10, listed: 12 })

type Slot = readonly [row: number, col: number]

const around = (columns: number): readonly Slot[] => [
  ...Array.from({ length: columns }, (_, col): Slot => [0, col]),
  [1, columns - 1],
  ...Array.from({ length: columns }, (_, col): Slot => [2, columns - 1 - col]),
  [1, 0],
]

const ring: Readonly<Record<number, { readonly columns: number; readonly taken: readonly number[] }>> = {
  3: { columns: 3, taken: [1, 4, 6] },
  4: { columns: 3, taken: [1, 3, 5, 7] },
  5: { columns: 3, taken: [1, 3, 4, 6, 7] },
  6: { columns: 3, taken: [0, 2, 3, 4, 6, 7] },
  7: { columns: 3, taken: [0, 1, 2, 3, 4, 6, 7] },
  8: { columns: 3, taken: [0, 1, 2, 3, 4, 5, 6, 7] },
  9: { columns: 4, taken: [0, 1, 2, 3, 4, 5, 6, 8, 9] },
  10: { columns: 4, taken: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9] },
}

const flat = { t: 0, r: 0, b: 0, l: 0 } as const

const refuse = (note: string): never => {
  throw new BlockPropertyError("steps", `cycle: ${note}`)
}

function turnOf([fromRow, fromCol]: Slot, [toRow, toCol]: Slot, columns: number): string {
  const across = toCol > fromCol ? "right" : "left"
  const along = toRow > fromRow ? "down" : "up"
  if (fromRow === toRow) return across
  if (fromCol === toCol) return along
  const middle = { row: 1, col: (columns - 1) / 2 }
  const reach = (row: number, col: number) => Math.abs(row - middle.row) + Math.abs(col - middle.col)
  return reach(fromRow, toCol) >= reach(toRow, fromCol) ? `${across}-${along}` : `${along}-${across}`
}

export const cycle = defineBlock({
  name: "cycle",
  need: "explain",
  purpose: "Show steps that repeat around a closed loop.",
  guidance:
    "Name three to ten steps in the same grammatical form, in the order they run; the last leads back to the first. Use the hub to name what the loop is about.",
  layout: "grid",
  minimum: blockRules({ w: 720 }),
  props: {
    steps: names(["More sellers join", "Choice widens", "More buyers come", "Sales per seller rise"], {
      min: 2,
      max: rules.listed,
    }),
    hub: text("Growth flywheel"),
  },
  variants: [],
  build: ({ steps, hub }, kit) => {
    if (steps.length < rules.fewest)
      refuse("two steps that feed each other are a pair, not a cycle: use cause and effect, or add the steps between")
    if (steps.length > rules.most)
      refuse(`keep ${String(rules.most)} steps at most: group them into three to five named phases`)
    const named = steps.map((step) => step.trim())
    if (named.includes(hub.trim())) refuse("the hub names the loop, so it cannot repeat a step")
    const { columns, taken } = ring[named.length]!
    const slots = taken.map((at) => around(columns)[at]!)
    const sized = { w: "fill", h: "fill", minH: "{sizing.step}" } as const
    return {
      type: "frame",
      name: "Cycle",
      props: {
        box: { x: 0, y: 0, w: "{layout.region.cycle.w}", h: 0, rotation: 0, flipH: false, flipV: false },
        sizing: { w: "fixed", h: "hug" },
        layout: {
          mode: "grid",
          columns: Array.from({ length: columns }, () => ({ fr: 1 })),
          rows: ["hug", "hug", "hug"],
          gap: "{space.400}",
          padding: flat,
        },
      },
      children: [
        ...named.map((name, at) =>
          kit.part(
            "node",
            { name, text: name, size: "small", align: "center" },
            { sizing: sized, cell: { row: slots[at]![0], col: slots[at]![1] } },
          ),
        ),
        ...(hub.trim() === ""
          ? []
          : [
              kit.part(
                "node",
                {
                  name: "Hub",
                  text: hub.trim(),
                  size: "small",
                  align: "center",
                  tone: "light",
                  emphasis: "emphasised",
                },
                { sizing: sized, cell: { row: 1, col: 1, colSpan: columns - 2 } },
              ),
            ]),
        ...named.map((name, at) => {
          const next = (at + 1) % named.length
          return kit.part("cycle-arc", {
            name: `${name} to ${named[next]!}`,
            from: name,
            to: named[next]!,
            direction: turnOf(slots[at]!, slots[next]!, columns),
          })
        }),
      ],
    }
  },
})
