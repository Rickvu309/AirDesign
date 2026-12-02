import {
  aspect,
  BlockPropertyError,
  blockRules,
  filled,
  keysOf,
  picture,
  records,
  text,
  counts,
} from "../block-props.js"
import type { LayoutFrame } from "../block-tree.js"
import { defineBlock } from "./define-block.js"
import { pictureBox } from "./picture-box.js"

const flat = { t: 0, r: 0, b: 0, l: 0 } as const
const letters = "ABCDEF"
const rules = blockRules({
  ...counts({ fewest: 2, standard: 4, columns: 3 }),
  panelShare: 16,
  gutterShare: 1,
  wideOnly: 1280,
  pairHeight: 292,
  gridHeight: 132,
  twoColumnsWidth: 518,
  threeColumnsWidth: 400,
})
const minimum = blockRules({ w: 1090, h: 644 })
const split = "Split the figure across two slides, each with its own title and caption."
const sample = [
  { caption: "Average land surface temperature (°C).", missing: "Temperature map pending." },
  { caption: "Tree canopy coverage (% of land area).", missing: "Canopy map pending." },
]

const panelProperty = records({ picture: picture(), caption: text(""), missing: text("") }, sample, {
  min: 0,
  max: letters.length,
})

export const figurePanels = defineBlock({
  name: "figure-panels",
  need: "show",
  purpose: "Show a scientific finding across lettered panels with a shared caption.",
  guidance:
    "Give two to six panels in reading order on 16:9, or up to four on 4:3. Start the caption with the figure's finding. Give each panel a picture and a short description. Use a shared aspect ratio to align the pictures without cutting off their content. Define any symbols and abbreviations in those descriptions or in the figure. If an absent panel is evidence, describe it and give the reason in missing. Provide a credit for reused imagery. For one panel, use annotated-picture or a chart that fits the data.",
  layout: "grid",
  minimum: (props) => (props.panels.length <= rules.standard ? minimum : { ...minimum, w: rules.wideOnly }),
  props: {
    title: filled("South Florida’s east coast was hotter"),
    finding: filled(
      "In 2023, higher surface temperatures followed the east coast. Tree cover was sparse in parts of that strip.",
    ),
    aspect: aspect(413 / 320),
    panels: { ...panelProperty, type: `${panelProperty.type}. ${split}` },
    credit: text("Adapted from O’Shea et al., PLOS One (2026), figure 2 · CC BY 4.0"),
  },
  variants: [],
  advice: split,
  bodyWidthAdvice: { field: "panels", note: `4:3 holds up to four panels. ${split}` },
  build: ({ title, finding, aspect, panels, credit }, kit) => {
    if (panels.length < rules.fewest)
      throw new BlockPropertyError(
        "panels",
        "Give at least two panels. Use annotated-picture or the matching chart block for one.",
      )

    const columns = panels.length > rules.standard ? rules.columns : rules.fewest
    const panelBox = pictureBox(aspect, {
      w: columns === rules.columns ? rules.threeColumnsWidth : rules.twoColumnsWidth,
      h: panels.length === rules.fewest ? rules.pairHeight : rules.gridHeight,
    })
    const gutter = (panelBox.w * rules.gutterShare) / rules.panelShare
    const panelsTracks = Array.from({ length: columns * 2 - 1 }, (_, at) => ({
      px: at % 2 === 0 ? panelBox.w : gutter,
    }))
    const captionTracks =
      panels.length === rules.fewest
        ? panelsTracks
        : Array.from({ length: columns * 2 - 1 }, (_, at) => ({
            fr: at % 2 === 0 ? rules.panelShare : rules.gutterShare,
          }))
    const keys = keysOf(panels.map(({ picture, caption }) => picture || caption || ""))
    const shown = panels.map(({ picture: image = "", caption = "", missing = "" }, at) => {
      const letter = letters.charAt(at)
      if (caption.trim() === "") throw new BlockPropertyError("panels", `Give a caption for panel ${letter}.`)
      if (image === "" && missing.trim() === "")
        throw new BlockPropertyError(
          "panels",
          `Give the picture for panel ${letter} or remove it. If its absence matters, give the reason in missing.`,
        )
      return { image, caption, missing: image === "" ? missing : "", letter, key: keys[at]! }
    })
    const cellOf = (at: number) => ({ row: Math.floor(at / columns), col: (at % columns) * 2 })
    const grid: LayoutFrame = {
      type: "frame",
      name: "Panels",
      props: {
        sizing: { w: "hug", h: "hug" },
        layout: {
          mode: "grid",
          columns: panelsTracks,
          rows: Array.from({ length: Math.ceil(shown.length / columns) }, (): "hug" => "hug"),
          gap: 0,
          padding: flat,
        },
      },
      children: shown.map(({ image, letter, key }, at) => ({
        type: "frame",
        name: `Panel: ${key}`,
        props: {
          cell: cellOf(at),
          sizing: { w: "fill", h: "hug" },
          layout: {
            mode: "column",
            gap: "{space.100}",
            padding: at < columns ? flat : { ...flat, t: "{space.200}" },
            align: "top-left",
          },
        },
        children: [
          kit.part("marker-number", { name: "Panel letter", letter, size: "large" }),
          kit.part(
            "picture-mask",
            { name: "Panel picture", picture: image, fit: "fit" },
            {
              box: panelBox,
              sizing: { w: "fixed", h: "fixed" },
            },
          ),
        ],
      })),
    }
    const caption: LayoutFrame = {
      type: "frame",
      name: "Caption",
      props: {
        sizing: { w: "fill", h: "hug" },
        layout: { mode: "column", gap: "{space.100}", padding: flat, align: "top-left" },
      },
      children: [
        kit.part("caption", { name: "Finding", size: "compact", text: finding }),
        {
          type: "frame",
          name: "Panel captions",
          props: {
            sizing: { w: "fill", h: "hug" },
            layout: {
              mode: "grid",
              columns: captionTracks,
              rows: Array.from({ length: Math.ceil(shown.length / columns) }, () => "hug"),
              gap: 0,
              padding: flat,
            },
          },
          children: shown.map(({ letter, caption, missing, key }, at) =>
            kit.part(
              "caption",
              {
                name: `Panel caption: ${key}`,
                size: "compact",
                text: `**${letter}** ${caption.trim()}${missing === "" ? "" : ` ${missing.trim()}`}`,
              },
              { cell: cellOf(at) },
            ),
          ),
        },
      ],
    }
    return {
      type: "frame",
      name: "Figure panels",
      props: {
        box: {
          x: 0,
          y: 0,
          w: panels.length === rules.fewest ? "{layout.region.figurePanels.pair.w}" : "{layout.region.body.w}",
          h: "{layout.region.figurePanels.h}",
          rotation: 0,
          flipH: false,
          flipV: false,
        },
        sizing: { w: "fixed", h: "fixed" },
        layout: { mode: "column", gap: "{space.200}", padding: flat, align: "top-left" },
      },
      children: [
        kit.part("header", { name: "Title", text: title, size: "small" }),
        grid,
        caption,
        ...(credit === "" ? [] : [kit.part("caption", { name: "Credit", size: "compact", text: credit })]),
      ],
    }
  },
})
