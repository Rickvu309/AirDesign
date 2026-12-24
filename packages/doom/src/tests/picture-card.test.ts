import { expect, it } from "vitest"
import type { Doom } from "../model/index.js"
import { childrenOf, propOf } from "../model/index.js"
import type { Hex } from "../model/index.js"
import { type Intent, readIntent } from "../intents/index.js"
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

it("puts a picture inserted with a crop or a fit of its own straight on a dark slide", () => {
  const photo = "b".repeat(64)
  const box = { x: 0, y: 0, w: 1920, h: 1080 }
  const dark = started(
    land(sampleDeck(), [{ node: slide, prop: "fills", value: [{ kind: "solid", color: slideColors.dark }] }]),
  )
  const placed = (look: object) => {
    const read = readIntent({ op: "insert", kind: "picture", parent: slide, fill: { image: photo }, box, ...look })
    if ("refused" in read) throw new Error(JSON.stringify(read))
    const pictures = new Map([[photo, { width: 2400, height: 1600, alpha: false }]])
    return lastChild(apply(dark, compiled(dark, read as Intent, minter(), { pictures })), slide)
  }
  const scrim = { gradient: ["text", "text"], opacity: 0.6 }
  for (const look of [
    { fit: "fill" },
    { fit: "tile" },
    { crop: { left: 10 } },
    { fill: { image: photo, fit: "fill" } },
    { fill: [{ image: photo, fit: "fill" }, scrim] },
  ]) {
    expect(placed(look).type, JSON.stringify(look)).toBe("shape")
    expect(propOf(placed(look), "box"), JSON.stringify(look)).toMatchObject(box)
  }
  expect(placed({ fit: "fit" }).type).toBe("frame")
  expect(placed({ fill: [{ image: photo }, scrim] }).type).toBe("frame")
})

it("takes the card away under a picture that turns see-through, puts it back after, and leaves a colored tile alone", () => {
  const [photo, cut] = ["b".repeat(64), "c".repeat(64)]
  const dark = started(
    land(sampleDeck(), [{ node: slide, prop: "fills", value: [{ kind: "solid", color: slideColors.dark }] }]),
  )
  const reading = { pictures: new Map([[photo, { width: 600, height: 200, alpha: false }]]) }
  const box = { x: 400, y: 300, w: 600, h: 200 }
  const add = { op: "insert", kind: "picture", parent: slide, fill: { image: photo }, box } as const
  const placed = apply(dark, compiled(dark, add, minter(), reading))
  const card = lastChild(placed, slide)
  const picture = childrenOf(placed, card.id)[0]!.id
  const turned = (doom: Doom, from: string, to: string, shown: boolean) =>
    apply(doom, compiled(doom, { op: "repaint", target: picture, from, to, card: shown }, minter()))
  const cardFills = (doom: Doom) => propOf(doom.nodes.get(card.id)!, "fills")
  const clear = turned(placed, photo, cut, false)
  expect(cardFills(clear)).toEqual([])
  expect(cardFills(turned(clear, cut, photo, true))).toEqual([{ kind: "solid", color: defaults.cardFill }])
  const tile = [{ kind: "solid", color: slideColors.dark }] as const
  const colored = apply(placed, compiled(placed, { op: "update", target: card.id, fill: slideColors.dark }, minter()))
  expect(cardFills(turned(colored, photo, cut, false))).toEqual(tile)
})
