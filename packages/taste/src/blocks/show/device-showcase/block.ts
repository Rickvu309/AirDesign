import { advise, choice, type Entry, filled, keysOf, picture, records, counts } from "../../../tree/index.js"
import { type Child, columnFrame, originBox, rowFrame } from "../../../tree/index.js"
import { defineBlock } from "../../../families/kit/index.js"

export const deviceShowcaseRules = counts({ fewest: 2, most: 3, listed: 8 })
const desktops = ["browser", "laptop"] as const

type Screen = { readonly picture: string; readonly label: string }

function screensOf(screens: readonly Entry[]): readonly Screen[] {
  if (screens.length < deviceShowcaseRules.fewest)
    advise("screens", "block-count", "one screen shows no flow. Give two or three, or use screenshot for one.")
  if (screens.length > deviceShowcaseRules.most)
    advise(
      "screens",
      "block-count",
      `${String(screens.length)} screens are more than the ${String(deviceShowcaseRules.most)} that stay readable together. Pick those that make the point, or use picture-grid.`,
    )
  return screens.map(({ picture = "", label = "" }) => ({ picture, label: label.trim() }))
}

export const deviceShowcase = defineBlock({
  name: "device-showcase",
  evidence: ["Photos or screens of the real thing"],
  purpose: "Show a product’s flow as two or three real screens in device outlines, each labelled.",
  guidance: `Say the point in the slide title. Give two or ${String(deviceShowcaseRules.most)} screens in the order of the flow, each the https address of a real screenshot of the product in use, with any real person's data replaced, and a short label that says what the screen shows; labels in one form. Every screen sits in the same outline at one size: browser for web pages, laptop for desktop windows. For one screen use screenshot; for more, pick the steps that make the point or use picture-grid.`,
  layout: "grid",
  minimum: { w: "{sizing.deviceShowcase.minimum.w}", h: "{sizing.deviceShowcase.minimum.h}" },
  props: {
    device: choice(desktops, "browser"),
    screens: {
      ...records(
        { picture: picture(), label: filled("Open the deck") },
        [{ label: "Find the deck" }, { label: "Edit the slides" }, { label: "Present the deck" }],
        { min: 1, max: deviceShowcaseRules.listed },
      ),
      type: `up to ${String(deviceShowcaseRules.listed)} screen records, ${String(deviceShowcaseRules.fewest)} or ${String(deviceShowcaseRules.most)} reading best. Give each a picture as an HTTPS address or deck asset hash and a short one-line label. Use screenshot for one view or picture-grid for a larger set`,
    },
  },
  variants: [],
  build: ({ device, screens }, kit) => {
    const shown = screensOf(screens)
    const keys = keysOf(shown.map(({ label }) => label))
    const columns = shown.length <= deviceShowcaseRules.most ? shown.length : Math.ceil(shown.length / 2)
    const lines = Array.from({ length: Math.ceil(shown.length / columns) }, (_, row) => row)
    const outline = ({ picture: screen }: Screen, at: number): Child =>
      kit.part(
        "device-frame",
        { name: `Screen: ${keys[at]!}`, device },
        {
          sizing: { w: "fill", h: "fill" },
          children: [kit.part("picture-mask", { name: `Screen: ${keys[at]!} picture`, picture: screen })],
        },
      )
    const labelOf = ({ label }: Screen, at: number): Child =>
      kit.part("caption", { name: `Screen: ${keys[at]!} label`, text: label, size: "body", ink: "inherit" })
    return columnFrame(
      "Device showcase",
      {
        box: originBox(
          "{layout.region.body.w}",
          lines.length > 1 ? "{layout.region.body.h}" : "{layout.region.tiles.h}",
        ),
        sizing: { w: "fixed", h: "fixed" },
        gap: "{gap.group}",
        align: "top-center",
      },
      [
        ...lines.flatMap((row) => {
          const own = row === 0 ? "" : ` ${String(row + 1)}`
          const inRow = (drawn: readonly Child[]): readonly Child[] => {
            const given = drawn.slice(row * columns, (row + 1) * columns)
            const open = Array.from({ length: columns - given.length }, (_, at) =>
              columnFrame(`Open place ${String(at + 1)}`, { sizing: { w: "fill", h: "hug" } }, []),
            )
            return [...given, ...open]
          }
          return [
            rowFrame(
              `Devices${own}`,
              { sizing: { w: "fill", h: "fill" }, gap: "{space.1400}" },
              inRow(shown.map(outline)),
            ),
            rowFrame(
              `Labels${own}`,
              { sizing: { w: "fill", h: "hug" }, gap: "{space.1400}" },
              inRow(shown.map(labelOf)),
            ),
          ]
        }),
      ],
    )
  },
  advice: "Use shorter labels, or fewer screens.",
})
