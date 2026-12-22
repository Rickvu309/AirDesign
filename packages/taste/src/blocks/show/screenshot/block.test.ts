import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { block, blocks, formats, problemRules, styles } from "../../../index.js"
import { sampleOf } from "../../../testing/samples.js"
import { drawnWith, noted } from "../../../testing/noted.js"

type Box = { readonly x: number; readonly y: number; readonly w: number; readonly h: number }

const estimate = doom.measureWith({})
const sample = sampleOf("screenshot")
const devices = ["browser", "laptop", "phone", "none"] as const
const onPhone = [
  { text: "Agent's slide named", x: 0.9, y: 0.1 },
  { text: "Your slide shown", x: 0.1, y: 0.6 },
]
const sampled = (device: (typeof devices)[number]) => ({
  ...sample,
  device,
  ...(device === "phone" ? { callouts: onPhone } : {}),
})

function placed(props: object, style = styles[0]!, format = formats[0]!, size?: { w: number; h: number }) {
  const tree = block("screenshot", props, { theme: style.theme, size: format.size })
  const own = tree.props as doom.Props
  const sized = size === undefined ? tree : { ...tree, props: { ...own, box: { ...own.box, ...size } } }
  const grown = doom.doomFromTree({ theme: style.theme, size: format.size, slides: [{ children: [sized] }] })
  const slide = grown.slides[0]!
  const boxes = new Map<string, Box>()
  const walk = (nodes: readonly doom.Resolved[], at: { x: number; y: number }) => {
    for (const node of nodes) {
      const box = { x: at.x + node.box.x, y: at.y + node.box.y, w: node.box.w, h: node.box.h }
      boxes.set(doom.propOf(grown.doom.nodes.get(node.id as doom.NodeId), "name") ?? node.id, box)
      walk(node.children, box)
    }
  }
  walk(doom.resolveSlide(grown.doom, slide, estimate), { x: 0, y: 0 })
  return {
    root: own,
    at: (name: string) => boxes.get(name)!,
    problems: () => doom.layoutProblems(grown.doom, [slide], estimate, problemRules),
  }
}

describe("the screenshot block", () => {
  it.each(devices)(
    "draws the sample in a %s outline without problems at its minimum, default and wider boxes",
    (device) => {
      const props = sampled(device)
      for (const style of styles)
        for (const format of formats) {
          const { root } = placed(props, style, format)
          const least = { w: root.sizing.minW!, h: root.sizing.minH! }
          const wide = {
            w: Math.min(root.box.w * 1.5, Number(format.variables["layout.region.body.w"])),
            h: root.box.h,
          }
          for (const size of [least, { w: root.box.w, h: root.box.h }, wide])
            expect(placed(props, style, format, size).problems(), `${device} ${style.id} ${format.name}`).toEqual([])
        }
    },
  )

  it.each(devices)(
    "puts each callout's dot on its spot of the %s screen and its tag beside it, toward the middle",
    (device) => {
      const props = sampled(device)
      const drawing = placed(props)
      const screen = drawing.at("Screen picture")
      for (const [at, { x, y }] of (props.callouts as readonly { x: number; y: number }[]).entries()) {
        const spot = drawing.at(`Callout ${String(at + 1)} spot`)
        const tag = drawing.at(`Callout ${String(at + 1)} tag`)
        expect(spot.x).toBeCloseTo(screen.x + x * screen.w)
        expect(spot.y).toBeCloseTo(screen.y + y * screen.h)
        expect(tag.y + tag.h / 2).toBeCloseTo(spot.y)
        if (x <= 0.5) expect(tag.x).toBeGreaterThan(spot.x)
        else expect(tag.x + tag.w).toBeLessThan(spot.x)
      }
    },
  )

  it("refuses a callout whose tag cannot sit beside its spot on the screen, saying what to move", () => {
    const centred = [{ text: "Agent's slide named", x: 0.5, y: 0.5 }]
    expect(() => placed({ device: "phone", callouts: centred })).toThrow(
      /callout 1 has no room beside its spot on the phone screen.*move x toward an edge/,
    )
    expect(() => placed({ device: "browser", callouts: centred })).not.toThrow()
    const low = [{ text: "Agent's slide named", x: 0.2, y: 0.99 }]
    expect(() => placed({ device: "browser", callouts: low })).toThrow(
      /callout 1 runs off the browser screen.*Move y away/,
    )
  })

  it("holds a phone to 480 by 640 and a desktop screen to 820 by 520", () => {
    expect(placed({ device: "phone" }).root.sizing).toMatchObject({ minW: 480, minH: 640 })
    for (const device of ["browser", "laptop", "none"])
      expect(placed({ device }).root.sizing).toMatchObject({ minW: 820, minH: 520 })
    expect(blocks().find(({ name }) => name === "screenshot")!.minimum).toEqual({ w: 820, h: 520 })
  })

  it("notes more than two callouts and a long one, and draws them until they collide or leave the screen", () => {
    const spread = [0.2, 0.4, 0.6, 0.8].map((y) => ({ text: "Saved", x: 0.2, y }))
    expect(noted("screenshot", { callouts: spread })).toEqual(drawnWith(["callouts", "block-count", "4 callouts"]))
    expect(noted("screenshot", { callouts: [{ text: "Every edit is saved to the server", x: 0.2, y: 0.5 }] })).toEqual(
      drawnWith(["callouts.0.text", "block-words", "33 characters"]),
    )
    expect(() => placed({ callouts: spread.map((each) => ({ ...each, y: 0.5 })) })).toThrow(/overlaps/)
    expect(() => placed({ callouts: [{ text: "word ".repeat(12).trim(), x: 0.2, y: 0.5 }] })).toThrow(/no room beside/)
  })

  it("keeps the outline with a neutral screen when no picture is given", () => {
    const tree = block("screenshot", { device: "phone" }, { theme: styles[0]!.theme, size: formats[0]!.size })
    const picture = JSON.stringify(tree).match(/"name":"Screen picture".*?"fills":(\[[^\]]*\])/)?.[1]
    expect(JSON.parse(picture!)).toEqual([{ kind: "solid", color: { var: "background2" } }])
  })
})

describe("the screenshot caption", () => {
  it("keeps its last two words together, so no line ends with a lone word", () => {
    const tree = block(
      "screenshot",
      { device: "phone", caption: "While you review slide 2, an agent changes slide 3." },
      { theme: styles[0]!.theme, size: formats[0]!.size },
    )
    expect(JSON.stringify(tree)).toContain("an agent changes slide\u00a03.")
  })
})
