import {
  aspect,
  advise,
  BlockPropertyError,
  type Entry,
  filled,
  keysOf,
  picture,
  records,
  text,
  counts,
} from "../../../tree/index.js"
import { rowFrame, type Child, type LayoutFrame, columnFrame, originBox } from "../../../tree/index.js"
import type { Kit } from "../../../parts/index.js"
import { titleMeaning } from "../../../families/charts/index.js"
import { defineBlock } from "../../../families/kit/index.js"

const logoWallRules = counts({ fewest: 4, most: 30, inRow: 5, roomy: 20, inCrowdedRow: 8, listed: 40 })
const pictureRatio = aspect(1)
type Mark = { readonly company: string; readonly picture: string; readonly ratio: number }

const refuse = (field: string, note: string): never => {
  throw new BlockPropertyError(field, `logo-wall: ${note}`)
}

function marksOf(logos: readonly Entry[]): readonly Mark[] {
  if (logos.length < logoWallRules.fewest)
    advise(
      "logos",
      "block-count",
      `${String(logos.length)} ${logos.length === 1 ? "logo makes" : "logos make"} a thin wall; it reads best with four or more. Name two or three in the text, or show one client in a case card.`,
    )
  if (logos.length > logoWallRules.most)
    advise(
      "logos",
      "block-count",
      `${String(logos.length)} logos are more than the ${String(logoWallRules.most)} a wall reads well with. Keep those that matter, or split them into labelled walls.`,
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

function rowsOf(kit: Kit, marks: readonly Mark[], keys: readonly string[], crowded: boolean): readonly LayoutFrame[] {
  const most = crowded ? logoWallRules.inCrowdedRow : logoWallRules.inRow
  const rows = Math.ceil(marks.length / most)
  const perRow = Math.ceil(marks.length / rows)
  return Array.from({ length: rows }, (_, row) =>
    rowFrame(
      `Row ${String(row + 1)}`,
      { sizing: { w: "hug", h: "hug" }, gap: crowded ? "{gap.group}" : "{gap.related}", align: "center-center" },
      marks.slice(row * perRow, (row + 1) * perRow).map(({ company, picture, ratio }, at): Child =>
        kit.part(
          "logo",
          {
            name: `Logo: ${keys[row * perRow + at]!}`,
            company,
            picture,
            ratio,
            padding: crowded ? "none" : "regular",
          },
          crowded ? { box: originBox(kit.number("{space.2000}"), "{sizing.logo}") } : {},
        ),
      ),
    ),
  )
}

export const logoWall = defineBlock({
  name: "logo-wall",
  evidence: ["Customer, partner or investor logos"],
  purpose: "Show customers, partners or investors as logos of equal weight on an even grid.",
  guidance: `Give four to ${String(logoWallRules.most)} logos, each with the company name and a whole, unaltered mark on a transparent background. Each logo is sized by its shape: a wide wordmark gets a little more area than a square badge, so both carry the same visual weight, five to a row, or eight smaller ones past twenty. A logo without a picture shows the company's name. Give the version of each logo made for a light background. On a dark style every logo sits on its own light tile. Name the relationship in the title, such as customers, partners or investors. If the wall needs more than ten new pictures, insert the first ten and add up to ten per execute call. On each update keep the existing logos with their stored picture hashes from \`origin.props.logos\`. For more than thirty, keep the ones that matter or split them into labelled walls.`,
  layout: "grid",
  minimum: { w: "{sizing.logoWall.minimum.w}" },
  partBindings: {
    "part.logo.width": "part.logo.large.w",
    "part.logo.size": "part.logo.large.h",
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
      type: `up to ${String(logoWallRules.listed)} logo records, ${String(logoWallRules.fewest)} to ${String(logoWallRules.most)} reading best, with company, picture and ratio. Split the wall if it exceeds the slide body. Use an HTTPS address or a deck asset hash for picture, or give only company for a text mark. With a picture, give ratio as its width over height from 0.1 to 20 in text, such as "3.4"`,
    },
  },
  variants: [],
  build: ({ title, logos }, kit) => {
    const marks = marksOf(logos)
    const keys = keysOf(marks.map(({ company }) => company))
    return columnFrame(
      "Logo wall",
      { box: originBox("{layout.region.body.w}", 0), sizing: { w: "fixed", h: "hug" }, gap: "{gap.section}" },
      [
        ...(title.trim() === "" ? [] : [kit.part("header", { name: "Title", text: title, size: "small" })]),
        columnFrame(
          "Logos",
          {
            sizing: { w: "fill", h: "hug" },
            gap: marks.length > logoWallRules.roomy ? "{gap.group}" : "{gap.related}",
            align: "top-center",
          },
          rowsOf(kit, marks, keys, marks.length > logoWallRules.roomy),
        ),
      ],
    )
  },
  advice: "Show fewer logos, or use a wider box.",
})
