import { BlockPropertyError, choice, type Entry, filled, keysOf, picture, records, counts } from "../block-props.js"
import type { Child } from "../block-tree.js"
import { defineBlock } from "./define-block.js"

export const deviceShowcaseRules = counts({ fewest: 2, most: 3, listed: 8 })

const flat = { t: 0, r: 0, b: 0, l: 0 } as const
const desktops = ["browser", "laptop"] as const

type Screen = { readonly picture: string; readonly label: string }

const refuse = (note: string): never => {
  throw new BlockPropertyError("screens", `device-showcase: ${note}`)
}

function screensOf(screens: readonly Entry[]): readonly Screen[] {
  if (screens.length < deviceShowcaseRules.fewest) refuse("give two screens or more; one screen goes in screenshot.")
  if (screens.length > deviceShowcaseRules.most)
    refuse(
      `${String(screens.length)} screens are too small to read side by side. Pick the ${String(deviceShowcaseRules.most)} that make the point, or use picture-grid.`,
    )
  return screens.map(({ picture = "", label = "" }) => ({ picture, label: label.trim() }))
}

export const deviceShowcase = defineBlock({
  name: "device-showcase",
  need: "show",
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
      type: `${String(deviceShowcaseRules.fewest)} to ${String(deviceShowcaseRules.most)} screen records. Give each a picture as an HTTPS address or deck asset hash and a short one-line label. Use screenshot for one view or picture-grid for a larger set`,
    },
  },
  variants: [],
  build: ({ device, screens }, kit) => {
    const shown = screensOf(screens)
    const keys = keysOf(shown.map(({ label }) => label))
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
    return {
      type: "frame",
      name: "Device showcase",
      props: {
        box: {
          x: 0,
          y: 0,
          w: "{layout.region.body.w}",
          h: "{layout.region.tiles.h}",
          rotation: 0,
          flipH: false,
          flipV: false,
        },
        sizing: { w: "fixed", h: "fixed" },
        layout: { mode: "column", gap: "{gap.group}", padding: flat, align: "top-center" },
      },
      children: [
        {
          type: "frame",
          name: "Devices",
          props: {
            sizing: { w: "fill", h: "fill" },
            layout: { mode: "row", gap: "{space.1400}", padding: flat, align: "top-left" },
          },
          children: shown.map(outline),
        },
        {
          type: "frame",
          name: "Labels",
          props: {
            sizing: { w: "fill", h: "hug" },
            layout: { mode: "row", gap: "{space.1400}", padding: flat, align: "top-left" },
          },
          children: shown.map(labelOf),
        },
      ],
    }
  },
  advice: "Use shorter labels, or fewer screens.",
})
