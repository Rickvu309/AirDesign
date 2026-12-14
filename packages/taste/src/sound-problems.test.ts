import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { soundProblems } from "./sound-problems.js"
import { styles } from "./variables/index.js"

const theme = styles.find((style) => style.id === "consulting")!.theme
const at = (x: number, y: number, w: number, h: number, rotation = 0) => ({
  x,
  y,
  w,
  h,
  rotation,
  flipH: false,
  flipV: false,
})

const slanted = "M0.1 0L1 0L1 1L0 1Z"

const balloon = (box: ReturnType<typeof at>) => ({
  type: "frame" as const,
  name: "Balloon",
  props: { box, origin: { block: "balloon", props: { text: "Lần thứ mười rồi" } } },
})

const pageWith = (box: ReturnType<typeof at>, outline = slanted, above: readonly ReturnType<typeof balloon>[] = []) => {
  const { doom: fold } = doom.doomFromTree({
    theme,
    slides: [
      {
        children: [
          {
            type: "frame" as const,
            name: "Panel 2",
            props: { box: at(300, 300, 480, 400), clip: true },
            children: [
              {
                type: "shape" as const,
                name: "Mask",
                props: { box: at(0, 0, 480, 400), geometry: { kind: "path" as const, d: outline }, mask: true },
              },
              {
                type: "frame" as const,
                name: "Sound effect",
                props: { box, origin: { block: "sound-effect", props: { text: "XOẠT!" } } },
              },
              ...above,
            ],
          },
        ],
      },
    ],
  })
  return { fold, slides: doom.slidesOf(fold).map(({ id }) => id) }
}

const found = (box: ReturnType<typeof at>, outline?: string, above?: readonly ReturnType<typeof balloon>[]) => {
  const { fold, slides } = pageWith(box, outline, above)
  return soundProblems(fold, slides).map(({ code, says }) => ({ code, says }))
}

describe("a sound effect inside a masked panel", () => {
  it("is named when the panel's slanted side cuts its letters, with the box that clears it", () => {
    expect(found(at(19, 24, 144, 88))).toEqual([
      {
        code: "sound-cut",
        says: `Its panel's outline cuts the letters. Move it to x 44, y 30 to keep it inside, or insert it on the slide above the panels to cross the border.`,
      },
    ])
  })

  it("says nothing when it sits inside the outline", () => {
    expect(found(at(60, 24, 144, 88))).toEqual([])
    expect(found(at(44, 30, 144, 88))).toEqual([])
    expect(found(at(19, 24, 144, 88), "M0 0L1 0L1 1L0 1Z")).toEqual([])
  })

  it("asks for a smaller box when no place in the panel holds it", () => {
    expect(found(at(0, 0, 470, 380))).toEqual([
      {
        code: "sound-cut",
        says: `Its panel's outline cuts the letters, and no place inside holds this box. Make it smaller, or insert it on the slide above the panels to cross the border.`,
      },
    ])
  })

  it("is named when a balloon drawn above it covers its letters, with a place clear of both", () => {
    expect(found(at(200, 20, 144, 120), undefined, [balloon(at(240, 10, 230, 180))])).toEqual([
      {
        code: "sound-cut",
        says: `A balloon covers the letters. Move it to x 96, y 20 to keep it clear, or move the balloon.`,
      },
    ])
    expect(found(at(96, 20, 144, 120), undefined, [balloon(at(240, 10, 230, 180))])).toEqual([])
  })
})
