import * as doom from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"
import fc from "fast-check"
import { expect, it } from "vitest"
import { recordStep, type Step } from "./doom-steps.js"

const grown = doom.doomFromTree({
  theme: testTheme,
  slides: [
    {
      children: [
        {
          type: "shape",
          name: "a",
          props: { box: { x: 0, y: 0, w: 100, h: 50, rotation: 0, flipH: false, flipV: false } },
        },
        {
          type: "shape",
          name: "b",
          props: { box: { x: 0, y: 0, w: 100, h: 50, rotation: 0, flipH: false, flipV: false } },
        },
      ],
    },
  ],
})
const nodes = [grown.ids.a!, grown.ids.b!]

const recorded = fc.array(
  fc.record({
    key: fc.constantFrom(undefined, "text:a", "text:b"),
    node: fc.nat(1),
    name: fc.constantFrom("a", "b", "Plan"),
    canJoin: fc.boolean(),
    guarded: fc.boolean(),
  }),
  { minLength: 1, maxLength: 12 },
)

it("keeps every step it held when it records one, joining only the open step of the same key", () => {
  fc.assert(
    fc.property(recorded, (presses) => {
      const steps: Step[] = []
      presses.forEach((press, at) => {
        const step: Step = {
          onces: [`o-${String(at)}`],
          before: grown.doom,
          writes: [{ node: nodes[press.node]!, prop: "name", value: press.name }],
          ...(press.key === undefined ? {} : { key: press.key }),
          ...(press.guarded ? { guarded: true as const } : {}),
          made: at,
        }
        const held = [...steps]
        recordStep(steps, step, press.canJoin)
        const open = held.at(-1)
        const joined = press.canJoin && press.key !== undefined && open?.guarded !== true && open?.key === press.key
        expect(steps.length).toBe(joined ? held.length : held.length + 1)
        expect(steps.slice(0, held.length - 1)).toEqual(held.slice(0, -1))
        if (joined) {
          expect(steps.at(-1)!.onces).toEqual([...open!.onces, ...step.onces])
          expect(steps.at(-1)!.writes).toEqual([...open!.writes, ...step.writes])
        } else {
          if (open !== undefined) expect(steps[held.length - 1]).toBe(open)
          expect(steps.at(-1)).toBe(step)
        }
      })
    }),
    { numRuns: 300 },
  )
})
