import { pastMost, BlockPropertyError, keysOf, names, text, counts } from "../../../tree/index.js"
import { type LayoutFrame, columnFrame, gridFrame, originBox } from "../../../tree/index.js"
import { defineBlock } from "../../../families/kit/index.js"

const rules = counts({ fewest: 3, most: 10, smallRing: 8, columns: 3, wideColumns: 4 })

type Slot = readonly [row: number, col: number]

const turn = 2 * Math.PI

const around = (columns: number): readonly Slot[] => [
  ...Array.from({ length: columns }, (_, col): Slot => [0, col]),
  [1, columns - 1],
  ...Array.from({ length: columns }, (_, col): Slot => [2, columns - 1 - col]),
  [1, 0],
]

const angleOf = ([row, col]: Slot, columns: number) => (Math.atan2(col - (columns - 1) / 2, 1 - row) + turn) % turn

const apart = (one: number, two: number) => Math.min(Math.abs(one - two), turn - Math.abs(one - two))

function ringOf(count: number): { readonly columns: number; readonly slots: readonly Slot[] } {
  const columns = count <= rules.smallRing ? rules.columns : Math.max(rules.wideColumns, Math.ceil(count / 2) - 1)
  const free = [...around(columns)]
  const taken = Array.from({ length: count }, (_, at) => {
    const aim = (turn * at) / count
    const nearest = free.reduce((best, slot) =>
      apart(angleOf(slot, columns), aim) < apart(angleOf(best, columns), aim) ? slot : best,
    )
    free.splice(free.indexOf(nearest), 1)
    return nearest
  })
  return { columns, slots: taken.toSorted((one, two) => angleOf(one, columns) - angleOf(two, columns)) }
}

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
  evidence: ["Steps in order or repeated in a loop"],
  purpose: "Show steps that repeat around a closed loop.",
  guidance:
    "Name three to ten steps in the same grammatical form, in the order they run; the last leads back to the first. Use the hub to name what the loop is about.",
  layout: "grid",
  minimum: { w: "{sizing.cycle.minimum.w}" },
  props: {
    steps: names(["More sellers join", "Choice widens", "More buyers come", "Sales per seller rise"], {
      min: rules.fewest,
      max: rules.most,
      deferMax: true,
      least: 2,
    }),
    hub: text("Growth flywheel"),
  },
  variants: [],
  build: ({ steps, hub }, kit) => {
    if (steps.length < rules.fewest)
      refuse("two steps that feed each other are a pair, not a cycle: use cause and effect, or add the steps between")
    pastMost("steps", steps.length, rules.most, {
      things: "steps",
      reads: "a cycle",
      fix: "Group them into three to five named phases.",
    })
    const named = steps.map((step) => step.trim())
    if (named.includes(hub.trim())) refuse("the hub names the loop, so it cannot repeat a step")
    const keys = keysOf(named, (at) => `Step ${String(at + 1)}`, ["Hub"])
    const { columns, slots } = ringOf(named.length)
    const sized = { w: "fill", h: "fill", minH: "{sizing.cycle.step.h}" } as const
    const ring: LayoutFrame = gridFrame(
      "Cycle",
      {
        sizing: { w: "fill", h: "hug", maxW: "{layout.region.cycle.ring.w}" },
        columns: Array.from({ length: columns }, () => ({ fr: 1 })),
        rows: ["hug", "hug", "hug"],
        gap: "{space.600}",
      },
      [
        ...named.map((name, at) =>
          kit.part(
            "node",
            { name: keys[at]!, text: name, textPart: "label", size: "small", align: "center" },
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
                  kind: "start",
                  size: "small",
                  align: "center",
                  tone: "light",
                  emphasis: "emphasised",
                },
                { sizing: sized, cell: { row: 1, col: 1, colSpan: columns - 2 } },
              ),
            ]),
        ...keys.map((key, at) => {
          const next = (at + 1) % keys.length
          return kit.part("cycle-arc", {
            name: `${key} to ${keys[next]!}`,
            from: key,
            to: keys[next]!,
            direction: turnOf(slots[at]!, slots[next]!, columns),
          })
        }),
      ],
    )
    return columnFrame(
      "Cycle layout",
      {
        box: originBox("{layout.region.cycle.w}", 0),
        sizing: { w: "fixed", h: "hug" },
        align: "top-center",
        gap: "{space.0}",
      },
      [ring],
    )
  },
})
