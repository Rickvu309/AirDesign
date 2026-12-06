import { describe, expect, it } from "vitest"
import { blueHex, greenHex, redHex } from "./testing/colors-art.js"
import { box, node, show, solid } from "./testing/read-pdf.js"

const white = [255, 255, 255]
const red = [255, 0, 0]
const blue = [0, 0, 255]

describe("the paint walk", () => {
  it("turns a layer about its centre and flips its art inside its box", async () => {
    const triangle = { kind: "path", d: "M0 0L100 0L0 100Z" } as const
    const { at } = await show([
      node("bar", { box: { ...box(0, 80, 200, 20), rotation: 90 }, fills: [solid(redHex)] }),
      node("flipped", {
        box: { ...box(250, 0, 100, 100), flipH: true },
        fills: [solid(blueHex)],
        geometry: triangle,
      }),
    ])
    expect([at(100, 10), at(100, 170), at(20, 90)]).toEqual([red, red, white])
    expect([at(340, 10), at(290, 10), at(260, 80)]).toEqual([blue, blue, white])
  })

  it("places children in their parent's space and clips them to it when asked", async () => {
    const child = () => node("child", { box: box(-20, 20, 60, 20), fills: [solid(redHex)] })
    const { at } = await show([
      node("clipped", { type: "frame", box: box(50, 50, 100, 100), clip: true, children: [child()] }),
      node("open", { type: "frame", box: box(250, 50, 100, 100), children: [child()] }),
    ])
    expect([at(60, 80), at(40, 80), at(260, 80), at(240, 80)]).toEqual([red, white, red, red])
  })

  it("fades a layer with children as one group, so overlapping children do not show through", async () => {
    const { at } = await show([
      node("group", {
        type: "frame",
        box: box(0, 0, 200, 100),
        opacity: 0.5,
        children: [
          node("under", { box: box(0, 0, 120, 100), fills: [solid(blueHex)] }),
          node("over", { box: box(80, 0, 120, 100), fills: [solid(redHex)] }),
        ],
      }),
    ])
    expect(at(100, 50)).toEqual(at(180, 50))
    expect(Math.abs(at(180, 50)[1] - 127.5)).toBeLessThan(2)
    expect(Math.abs(at(20, 50)[0] - 127.5)).toBeLessThan(2)
  })

  it("shows the layers after a mask only inside the mask's outline, and never paints the mask", async () => {
    const { at } = await show([
      node("mask", { box: box(0, 0, 100, 100), mask: true, geometry: { kind: "ellipse" }, fills: [solid(greenHex)] }),
      node("shown", { box: box(0, 0, 200, 100), fills: [solid(redHex)] }),
    ])
    expect([at(50, 50), at(3, 3), at(150, 50)]).toEqual([red, white, white])
  })
})
