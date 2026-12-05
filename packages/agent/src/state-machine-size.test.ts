import { formats } from "@airdesign/taste"
import { expect, it } from "vitest"

import { agent, ignoringEmptyPictures } from "./testing/block-size.js"

it.each(formats)("places a two-state state-machine at 1080 by 480 in $name", async ({ name, size }) => {
  const by = agent(size)
  const { fields } = await by.execute(`createDeck({ format: ${JSON.stringify(name)} })`)
  const { deck, slides } = fields
  const place = (w: number, h: number) =>
    by.execute(
      `insert(${JSON.stringify({
        kind: "block",
        block: "state-machine",
        parent: slides[0],
        box: { x: 120, y: 280, w, h },
        heading: "A declined card leaves payment due",
        object: "Online order payment",
        states: [
          { id: "awaiting", name: "Payment due" },
          { id: "paid", name: "Paid" },
        ],
        transitions: [
          { from: "$initial", to: "awaiting" },
          {
            from: "awaiting",
            to: "awaiting",
            event: "Decline",
            guard: "retry allowed",
            effect: "Ask for a new card",
          },
          { from: "awaiting", to: "paid", event: "Capture", guard: "authorized", effect: "Send receipt" },
          { from: "paid", to: "$final", event: "Settle" },
        ],
      })})`,
      deck,
    )
  expect((await place(1079, 480)).fields).toMatchObject({
    field: "box.w",
    note: expect.stringContaining("1080 px wide"),
  })
  expect((await place(1080, 479)).fields).toMatchObject({
    field: "box.h",
    note: expect.stringContaining("480 px tall"),
  })
  const placed = await place(1080, 480)
  expect(placed.ok, JSON.stringify(placed.fields)).toBe(true)
  expect(ignoringEmptyPictures(placed.fields.problems ?? [])).toEqual([])
})
