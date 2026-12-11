import * as doom from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"
import { expect, it } from "vitest"

import { detachedBlocks } from "./block-detached.js"

const grown = doom.doomFromTree({
  theme: testTheme,
  slides: [
    {
      name: "One",
      children: [
        {
          type: "frame",
          name: "chart",
          props: { origin: { block: "column", props: {} } },
          children: [
            { type: "shape", name: "label" },
            { type: "shape", name: "note" },
          ],
        },
      ],
    },
  ],
})
const id = (key: string) => grown.ids[key]!

it("names the field an agent changed, never the hand mark beside its kept text, as the cause of a detach", () => {
  const writes: readonly doom.Write[] = [
    { node: id("label"), prop: "hand.text.chars", value: true },
    { node: id("note"), prop: "box", value: { x: 0, y: 0, w: 10, h: 10, rotation: 0, flipH: false, flipV: false } },
    { node: id("chart"), prop: "origin", value: null },
  ]
  expect(detachedBlocks(grown.doom, writes)).toEqual([
    { code: "block-detached", node: id("chart"), layer: id("note"), field: "box" },
  ])
})
