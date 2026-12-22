import { type Resolved, propOf } from "@airdesign/doom"

import { advise, BlockPropertyError, choice, picture, spots, text, counts } from "../../../tree/index.js"
import { joinLastWords } from "../../../tree/index.js"
import { devices } from "../../../parts/index.js"
import { defineBlock, type Laid } from "../../../families/kit/index.js"
import { columnFrame, plotFrame } from "../../../tree/index.js"

const unit = { kind: "linear", min: 0, max: 1 } as const
const screenLeast = { w: "{sizing.screenshot.minimum.screen.w}", h: "{sizing.screenshot.minimum.screen.h}" } as const
const phoneLeast = { w: "{sizing.screenshot.minimum.phone.w}", h: "{sizing.screenshot.minimum.phone.h}" } as const
const rules = counts({ callouts: 2, listed: 6, characters: 24 })

type Box = { readonly x: number; readonly y: number; readonly w: number; readonly h: number }

const refuse = (note: string): never => {
  throw new BlockPropertyError("callouts", `screenshot: ${note}`)
}

function fitCallouts({ doom, drawn, variables }: Laid): void {
  const device = String(propOf(doom.nodes.get(drawn.id as never), "origin")?.props.device ?? "none")
  const where = device === "none" ? "screen" : `${device} screen`
  const boxes = new Map<string, Box>()
  const walk = (nodes: readonly Resolved[], x: number, y: number): void => {
    for (const node of nodes) {
      const box = { x: x + node.box.x, y: y + node.box.y, w: node.box.w, h: node.box.h }
      boxes.set(propOf(doom.nodes.get(node.id as never), "name") ?? node.id, box)
      walk(node.children, box.x, box.y)
    }
  }
  walk([drawn], 0, 0)
  const screen = boxes.get("Screen picture")
  const reach = Number(variables["part.callout.reach"])
  if (screen === undefined) return
  for (let at = 1; boxes.has(`Callout ${String(at)} spot`); at += 1) {
    const spot = boxes.get(`Callout ${String(at)} spot`)!
    const tag = boxes.get(`Callout ${String(at)} tag`)!
    const rightward = spot.x <= screen.x + screen.w / 2
    const room = rightward ? tag.x - spot.x : spot.x - (tag.x + tag.w)
    if (room < reach / 2 || tag.x < screen.x || tag.x + tag.w > screen.x + screen.w)
      refuse(
        `callout ${String(at)} has no room beside its spot on the ${where}. Use fewer words, move x toward an edge, or show the screen on a wider device.`,
      )
    if (tag.y < screen.y || tag.y + tag.h > screen.y + screen.h)
      refuse(
        `callout ${String(at)} runs off the ${where} at its spot. Move y away from the screen's top or bottom edge, or crop the screen so the detail sits further in.`,
      )
  }
}

const regionOf = (device: (typeof devices)[number]) =>
  device === "phone"
    ? ({ w: "{layout.region.phone.w}", h: "{layout.region.phone.h}" } as const)
    : ({ w: "{layout.region.screen.w}", h: "{layout.region.screen.h}" } as const)

export const screenshot = defineBlock({
  name: "screenshot",
  evidence: ["Photos or screens of the real thing"],
  purpose: "Show the real product's screen, with up to two short callouts.",
  guidance:
    "Give picture the https address of a screenshot of the real product, cropped to the part that makes the point, with any real person's data replaced by made-up data or covered by a solid box. The screen fills its outline and trims what does not fit evenly from both sides. Leave device as none for a screen cropped to a detail; set browser, laptop or phone when the picture is a whole web page, desktop window or phone screen, and keep one device across a deck. Say what the screen shows in the caption, or leave it empty when the slide's title says it. Callouts are optional: each is a few words with x and y from 0 to 1 across and down the screen at the detail it names, and two sit on different parts of the screen. A phone takes the box `layout.region.phone.w` by `layout.region.phone.h` and runs off its bottom edge, so place its bottom on the slide's edge or a panel's.",
  layout: "grid",
  minimum: ({ device }) => (device === "phone" ? phoneLeast : screenLeast),
  props: {
    picture: picture(),
    device: choice(devices, "none"),
    callouts: spots(
      [],
      rules.listed,
      `${String(rules.callouts)} or fewer read best; for more, zoom a crop of the detail instead`,
    ),
    caption: text("", "one sentence that says what the screen shows, or empty when the slide title says it"),
  },
  variants: [],
  fit: fitCallouts,
  build: ({ picture, device, callouts, caption }, kit) => {
    if (callouts.length > rules.callouts)
      advise(
        "callouts",
        "block-count",
        `${String(callouts.length)} callouts are more than the ${String(rules.callouts)} a screen reads well with. Zoom a crop of the detail instead.`,
      )
    callouts.forEach(({ text }, at) => {
      if ([...text].length > rules.characters)
        advise(
          `callouts.${String(at)}.text`,
          "block-words",
          `callout ${String(at + 1)} has ${String([...text].length)} characters, and one reads best at ${String(rules.characters)} or fewer. Keep it to a few words, and move a longer note into the text beside the screen.`,
        )
    })
    const shown = kit.part(
      "device-frame",
      { name: "Device", device },
      {
        sizing: { w: "fill", h: "fill" },
        children: [
          plotFrame("Screen", { sizing: { w: "fill", h: "fill" }, x: unit, y: unit }, [
            kit.part("picture-mask", { name: "Screen picture", picture }, { plot: { x: [0, 1], y: [0, 1] } }),
            ...callouts.map(({ text: words, x, y }, at) =>
              kit.part(
                "callout",
                { name: `Callout ${String(at + 1)}`, text: words, x, y, emphasis: "emphasised" },
                { plot: { x: [0, 1], y: [0, 1] } },
              ),
            ),
          ]),
        ],
      },
    )
    return columnFrame(
      "Screenshot",
      {
        box: { x: 0, y: 0, ...regionOf(device), rotation: 0, flipH: false, flipV: false },
        sizing: { w: "fixed", h: "fixed" },
        gap: "{gap.related}",
      },
      caption === ""
        ? [shown]
        : [shown, kit.part("caption", { name: "Caption", text: caption.split("\n").map(joinLastWords).join("\n") })],
    )
  },
})
