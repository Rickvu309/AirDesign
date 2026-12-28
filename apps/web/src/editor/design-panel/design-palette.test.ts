import * as doom from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"
import { expect, it } from "vitest"
import { lazyPalette } from "./design-palette"

const box = { x: 0, y: 0, w: 100, h: 100, rotation: 0, flipH: false, flipV: false }
const accent = { var: "accent1" } as const
const written = testTheme.colors.accent2

const { doom: view } = doom.doomFromTree({
  theme: testTheme,
  slides: [
    {
      children: [
        { type: "shape", props: { box, fills: [{ kind: "solid", color: accent }] } },
        { type: "shape", props: { box, fills: [{ kind: "solid", color: written }] } },
      ],
    },
  ],
})
const swatch = (hex: string) => hex.slice(1).toUpperCase()

it("counts the ink of words with no colour of their own, and the colours things move to", () => {
  const { doom: moving } = doom.doomFromTree({
    theme: testTheme,
    slides: [
      {
        props: { timing: { beats: 4, ground: { look: "flow", colors: [testTheme.colors.accent3] } } },
        children: [
          {
            type: "shape",
            props: {
              box,
              text: { chars: "Hello", spans: [], paras: [{}], style: "body", resize: "fixed", alignV: "top" },
              motion: { moves: [{ id: 1, to: { ink: written } }] },
            },
          },
        ],
      },
    ],
  })
  const { text, accent3 } = testTheme.colors
  expect(new Set(lazyPalette(testTheme, () => moving, "motion").deck)).toEqual(
    new Set([text, written, accent3].map(swatch)),
  )
})

it("counts a colour taken from the theme among a video's own, and leaves it to the template in a deck", () => {
  expect(lazyPalette(testTheme, () => view, "motion").deck).toEqual([swatch(testTheme.colors.accent1), swatch(written)])
  expect(lazyPalette(testTheme, () => view, "deck").deck).toEqual([swatch(written)])
})
