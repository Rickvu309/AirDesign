import { expect, it } from "vitest"
import type { Doom } from "../model/doom.js"
import { childrenOf, propOf } from "../model/doom-walk.js"
import type { Hex } from "../model/paint.js"
import { ids, land, sampleDeck } from "../testing/sample-deck.js"
import { apply, compiled, lastChild, minter, started } from "../testing/agent-fixtures.js"
import { slideColors } from "../testing/picture-card-art.js"
import { defaults } from "../testing/placement-rules.js"

const slide = ids.slide

it("puts an opaque logo placed on a dark slide inside a light rounded card, padded on every side", () => {
  const logo = "b".repeat(64)
  const filled = (color: Hex) =>
    started(land(sampleDeck(), [{ node: slide, prop: "fills", value: [{ kind: "solid", color }] }]))
  const dark = filled(slideColors.dark)
  const placed = (doom: Doom, alpha: boolean, box?: { x: number; y: number; w: number; h: number }) =>
    apply(
      doom,
      compiled(
        doom,
        {
          op: "insert",
          kind: "picture",
          parent: slide,
          fill: { image: logo },
          ...(box === undefined ? {} : { box }),
        },
        minter(),
        { pictures: new Map([[logo, { width: 600, height: 200, alpha }]]) },
      ),
    )
  const carded = placed(dark, false, { x: 400, y: 300, w: 600, h: 200 })
  const card = lastChild(carded, slide)
  expect(card.type).toBe("frame")
  expect(propOf(card, "fills")).toEqual([{ kind: "solid", color: defaults.cardFill }])
  expect(propOf(card, "radius")).toBe(defaults.cardRadius)
  const [picture] = childrenOf(carded, card.id)
  expect(propOf(picture!, "fills")).toEqual([{ kind: "image", asset: logo, fit: "fit" }])
  const inset = defaults.cardInset
  expect(propOf(picture!, "box")).toMatchObject({ x: inset, y: inset, w: 600, h: 200 })
  expect(propOf(card, "box")).toMatchObject({
    x: 400 - inset,
    y: 300 - inset,
    w: 600 + 2 * inset,
    h: 200 + 2 * inset,
  })
  expect(lastChild(placed(dark, false), slide).type).toBe("frame")
  expect(lastChild(placed(dark, true), slide).type).toBe("shape")
  expect(lastChild(placed(filled(slideColors.white), false), slide).type).toBe("shape")
})
