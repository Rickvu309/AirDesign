import {
  aspect,
  BlockPropertyError,
  type Entry,
  filled,
  keysOf,
  picture,
  records,
  text,
  counts,
} from "../block-props.js"
import { rowFrame, columnFrame, originBox } from "../block-tree.js"
import type { Kit } from "../parts/define-part.js"
import { titleMeaning } from "./chart.js"
import { defineBlock } from "./define-block.js"

const logoWallRules = counts({ fewest: 4, most: 30, inRow: 5, listed: 40 })
const pictureRatio = aspect(1)
type Mark = { readonly company: string; readonly picture: string; readonly ratio: number }

const refuse = (field: string, note: string): never => {
  throw new BlockPropertyError(field, `logo-wall: ${note}`)
}

function marksOf(logos: readonly Entry[]): readonly Mark[] {
  if (logos.length < logoWallRules.fewest)
    refuse("logos", "give four logos or more. Name two or three in the text, or show one client in a case card.")
  if (logos.length > logoWallRules.most)
    refuse(
      "logos",
      `${String(logos.length)} logos are too many to read. Keep the ${String(logoWallRules.most)} that matter, or split them into labelled walls.`,
    )
  return logos.map(({ company = "", picture = "", ratio = "" }, at) => {
    const given = ratio.trim() === "" ? pictureRatio.default : Number(ratio)
    if (!pictureRatio.accepts(given))
      refuse(
        `logos.${String(at)}.ratio`,
        `give logo ${String(at + 1)}'s ratio as its width over its height, such as 3.4.`,
      )
    if (picture === "" && ratio.trim() !== "")
      refuse(`logos.${String(at)}.ratio`, `logo ${String(at + 1)} has a ratio but no picture; give both, or neither.`)
    return { company: company.trim(), picture, ratio: given }
  })
}

function rowsOf(kit: Kit, marks: readonly Mark[], keys: readonly string[], most: number, gap: number) {
  const rows = Math.ceil(marks.length / most)
  const perRow = Math.floor(marks.length / rows)
  const extra = marks.length % rows
  return Array.from({ length: rows }, (_, row) => {
    const start = row * perRow + Math.min(row, extra)
    const end = start + perRow + Number(row < extra)
    return rowFrame(
      `Row ${String(row + 1)}`,
      { sizing: { w: "hug", h: "hug" }, gap, align: "center-center" },
      marks.slice(start, end).map(({ company, picture, ratio }, at) =>
        kit.part("logo", {
          name: `Logo: ${keys[start + at]!}`,
          company,
          picture,
          ratio,
          size: "large",
          padding: "regular",
        }),
      ),
    )
  })
}

export const logoWall = defineBlock({
  name: "logo-wall",
  need: "show",
  purpose: "Show customers, partners or investors as logos of equal weight on an even grid.",
  guidance: `Give four to ${String(logoWallRules.most)} logos, each with the company name and a whole, unaltered mark on a transparent background. Every logo gets the same area, so a wide wordmark and a round badge weigh the same, at most five to a row. A logo without a picture shows the company's name. Give the version of each logo made for a light background. On a dark style every logo sits on its own light tile. Name the relationship in the title, such as customers, partners or investors. If the wall needs more than ten new pictures, insert the first ten and add up to ten per execute call. On each update keep the existing logos with their stored picture hashes from \`origin.props.logos\`. For more than thirty, keep the ones that matter or split them into labelled walls.`,
  layout: "grid",
  minimum: { w: "{sizing.logoWall.minimum.w}" },
  partBindings: {
    "part.logo.large.h": "layout.region.logoWall.tile.h",
  },
  props: {
    title: text("AirDesign is built with these thirteen tools and standards", titleMeaning),
    logos: {
      ...records(
        { company: filled("Node.js"), picture: picture(), ratio: text("") },
        [
          "React",
          "Node.js",
          "Astro",
          "Lucide",
          "TypeScript",
          "fast-check",
          "pnpm",
          "GitHub",
          "Vite",
          "Vitest",
          "Fontsource",
          "Terrazzo",
          "JSON Schema",
        ].map((company) => ({ company })),
        { min: 1, max: logoWallRules.listed },
      ),
      type: `${String(logoWallRules.fewest)} to ${String(logoWallRules.most)} logo records with company, picture and ratio. Split the wall if it exceeds the slide body. Use an HTTPS address or a deck asset hash for picture, or give only company for a text mark. With a picture, give ratio as its width over height from 0.1 to 20 in text, such as "3.4"`,
    },
  },
  variants: [],
  build: ({ title, logos }, kit) => {
    const marks = marksOf(logos)
    const keys = keysOf(marks.map(({ company }) => company))
    const columns = Math.ceil(marks.length / Math.ceil(marks.length / logoWallRules.inRow))
    const gap = kit.number("{layout.region.logoWall.columnGap}")
    const slotWidth = kit.number("{part.logo.large.w}") + kit.number("{part.logo.plate.inset}")
    const width = columns * slotWidth + (columns - 1) * gap
    return columnFrame(
      "Logo wall",
      { box: originBox("{layout.region.body.w}", 0), sizing: { w: "fixed", h: "hug" }, align: "top-center" },
      [
        columnFrame("Exhibit", { box: originBox(width, 0), sizing: { w: "fixed", h: "hug" }, gap: "{gap.section}" }, [
          ...(title.trim() === "" ? [] : [kit.part("header", { name: "Title", text: title, size: "small" })]),
          columnFrame(
            "Logos",
            { sizing: { w: "fill", h: "hug" }, gap: "{gap.related}", align: "top-center" },
            rowsOf(kit, marks, keys, logoWallRules.inRow, gap),
          ),
        ]),
      ],
    )
  },
  advice: "Show fewer logos, or use a wider box.",
})
