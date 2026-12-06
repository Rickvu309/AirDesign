import { aspect, BlockPropertyError, filled, keysOf, picture, records, text, counts } from "../block-props.js"
import { type LayoutFrame, columnFrame, gridFrame, noPadding, originBox, rowFrame } from "../block-tree.js"
import { defineBlock } from "./define-block.js"
import { pictureBox } from "./picture-box.js"
const letters = "ABCDEF"
const rules = counts({ fewest: 2, standard: 4, columns: 3 })
const panelShare = "{layout.region.figurePanels.panelShare}"
const gutterShare = "{layout.region.figurePanels.gutterShare}"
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
  minimum: ({ panels }) => ({
    w:
      panels.length > rules.standard
        ? "{sizing.figurePanels.minimum.wide.w}"
        : panels.length === rules.fewest
          ? "{sizing.figurePanels.minimum.pair.w}"
          : "{sizing.figurePanels.minimum.w}",
    h: "{sizing.figurePanels.minimum.h}",
  }),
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
      w: kit.number(
        columns === rules.columns
          ? "{layout.region.figurePanels.threeColumns.panel.w}"
          : "{layout.region.figurePanels.twoColumns.panel.w}",
      ),
      h: kit.number(
        panels.length === rules.fewest
          ? "{layout.region.figurePanels.pair.panel.h}"
          : "{layout.region.figurePanels.grid.panel.h}",
      ),
    })
    const gutter = (panelBox.w * kit.number(gutterShare)) / kit.number(panelShare)
    const panelsTracks = Array.from({ length: columns * 2 - 1 }, (_, at) => ({
      px: at % 2 === 0 ? panelBox.w : gutter,
    }))
    const captionTracks = Array.from(
      { length: columns * 2 - 1 },
      (_, at) => ({ fr: at % 2 === 0 ? panelShare : gutterShare }) as const,
    )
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
    const grid: LayoutFrame = gridFrame(
      "Panels",
      {
        sizing: { w: "hug", h: "hug" },
        columns: panelsTracks,
        rows: Array.from({ length: Math.ceil(shown.length / columns) }, (): "hug" => "hug"),
      },
      shown.map(({ image, letter, key }, at) =>
        kit.part(
          "tile",
          { name: `Panel: ${key}`, surface: "clear" },
          {
            cell: cellOf(at),
            sizing: { w: "fill", h: "hug" },
            layout: {
              mode: "column",
              gap: "{space.100}",
              padding: at < columns ? noPadding : { ...noPadding, t: "{space.200}" },
              align: "top-left",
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
          },
        ),
      ),
    )
    const pair = panels.length === rules.fewest
    const findingLine = kit.part("caption", { name: "Finding", size: "compact", text: finding })
    const panelCaptions = shown.map(({ letter, caption, missing, key }, at) =>
      kit.part(
        "caption",
        {
          name: `Panel caption: ${key}`,
          size: "compact",
          text: `**${letter}** ${caption.trim()}${missing === "" ? "" : ` ${missing.trim()}`}`,
        },
        pair ? {} : { cell: cellOf(at) },
      ),
    )
    const credits = credit === "" ? [] : [kit.part("caption", { name: "Credit", size: "compact", text: credit })]
    if (pair)
      return columnFrame(
        "Figure panels",
        {
          box: originBox("{layout.region.body.w}", "{layout.region.figurePanels.h}"),
          sizing: { w: "fixed", h: "fixed" },
          gap: "{space.200}",
        },
        [
          kit.part("header", { name: "Title", text: title, size: "small" }),
          rowFrame("Figure", { sizing: { w: "fill", h: "hug" }, gap: "{gap.section}" }, [
            grid,
            columnFrame("Caption", { sizing: { w: "fill", h: "hug" }, gap: "{space.200}" }, [
              findingLine,
              columnFrame("Panel captions", { sizing: { w: "fill", h: "hug" }, gap: "{space.100}" }, panelCaptions),
              ...credits,
            ]),
          ]),
        ],
      )
    const caption: LayoutFrame = columnFrame("Caption", { sizing: { w: "fill", h: "hug" }, gap: "{space.100}" }, [
      findingLine,
      gridFrame(
        "Panel captions",
        {
          sizing: { w: "fill", h: "hug" },
          columns: captionTracks,
          rows: Array.from({ length: Math.ceil(shown.length / columns) }, () => "hug"),
        },
        panelCaptions,
      ),
    ])
    return columnFrame(
      "Figure panels",
      {
        box: originBox("{layout.region.body.w}", "{layout.region.figurePanels.h}"),
        sizing: { w: "fixed", h: "fixed" },
        gap: "{space.200}",
      },
      [kit.part("header", { name: "Title", text: title, size: "small" }), grid, caption, ...credits],
    )
  },
})
