import {
  advise,
  itemOrder,
  BlockPropertyError,
  filled,
  keysOf,
  picture,
  records,
  text,
  counts,
} from "../../../tree/index.js"
import { type Child, columnFrame, originBox, rowFrame } from "../../../tree/index.js"
import { ratingLevels } from "../../../parts/index.js"
import { type CardRow, cardColumns, mostCards } from "../../../families/tables/index.js"
import { chartHeader, subtitleMeaning, titleMeaning } from "../../../families/charts/index.js"
import { defineBlock } from "../../../families/kit/index.js"

const rules = counts({ most: 3, findings: 2 })

function findingsOf(words: string, field: string, kind: string) {
  const items = words
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
  if (items.length > rules.findings)
    advise(
      field,
      "block-count",
      `${String(items.length)} ${kind} on one card are more than the two a finalist card reads well with. Keep the two that decide it, or use weighted scoring for the full assessment.`,
    )
  return items
}

export const vendorShortlist = defineBlock({
  name: "vendor-shortlist",
  evidence: ["A shortlist with comparable criteria", "Alternatives with comparable criteria"],
  purpose: "Compare finalists in panel order, with the evidence for each rating and recommendation.",
  guidance:
    "Give two or three finalists in the panel's order, preferred first. State the common criteria in the subtitle. Score every finalist on the same 0–4 scale and leave an unknown score empty: that card shows no score. Give up to two strengths and two concerns as short lines of evidence per card. Use status for the panel's recommendation or the award decision, naming the stage. Use a comparison table for four or five finalists and weighted scoring for the full criteria breakdown.",
  layout: "grid",
  minimum: { w: "{sizing.vendorShortlist.minimum.w}", h: "{sizing.vendorShortlist.minimum.h}" },
  props: {
    title: text("The panel recommends Fenwick for the payroll pilot", titleMeaning),
    subtitle: text("UK payroll pilot, May 2026. Accuracy and recovery scored 0–4 overall", subtitleMeaning),
    vendors: records(
      {
        name: filled("Fenwick Payroll"),
        logo: picture(),
        score: text("", "0–4 as text, or empty if not assessed"),
        strengths: text("", "one short strength per line"),
        concerns: text("", "one short concern per line"),
        status: text("", "recommendation or award stage, or empty"),
      },
      [
        {
          name: "Fenwick Payroll",
          score: "4",
          strengths: "500 matches in 500 payslips\nRecovery in 18 minutes",
          concerns: "One recovery region\nManual backup verification",
          status: "Preferred for pilot",
        },
        {
          name: "Marsh Payroll",
          score: "2",
          strengths: "498 matches in 500 payslips\nTwo recovery regions",
          concerns: "Two overtime discrepancies\nRecovery in 51 minutes",
          status: "Reserve finalist",
        },
      ],
      { min: 1, max: mostCards, best: "2 to 3" },
    ),
    marker: itemOrder(),
  },
  variants: [],
  build: ({ title, subtitle, vendors, marker }, kit) => {
    if (vendors.length < 2 || vendors.length > rules.most)
      advise(
        "vendors",
        "block-count",
        vendors.length < 2
          ? "1 finalist is no shortlist; it reads best with two or three. Add the finalist it was chosen over."
          : `${String(vendors.length)} finalists are more than the ${String(rules.most)} a shortlist reads well with. Shortlist further, or compare them in an options table.`,
      )
    const entries = vendors.map(
      ({ name = "", logo = "", score = "", strengths = "", concerns = "", status = "" }, at) => {
        if (name.trim() === "") throw new BlockPropertyError("vendors", "Name every finalist.")
        const numeric = score.trim() === "" ? null : Number(score)
        if (numeric !== null && (!/^\d+$/u.test(score.trim()) || !Number.isInteger(numeric) || numeric > ratingLevels))
          throw new BlockPropertyError("vendors", "Use a whole score from 0 to 4, or leave it empty if not assessed.")
        return {
          name,
          logo,
          score: numeric,
          strengths: findingsOf(strengths, `vendors.${String(at)}.strengths`, "strengths"),
          concerns: findingsOf(concerns, `vendors.${String(at)}.concerns`, "concerns"),
          status,
        }
      },
    )
    const row = (name: string, content: (entry: (typeof entries)[number]) => readonly Child[]): CardRow => ({
      name,
      cells: entries.map(content),
    })
    const evidence = (name: string, items: readonly string[], state: "positive" | "caution"): Child[] =>
      items.length === 0
        ? []
        : [
            rowFrame(
              "Evidence heading",
              { sizing: { w: "fill", h: "hug" }, gap: "{gap.related}", align: "center-left" },
              [
                kit.part("status-mark", { name: "Mark", state }),
                kit.part("header", { name: "Heading", text: name, size: "smaller" }),
              ],
            ),
            kit.part("list-item", { name: "Evidence", text: items.join("\n"), size: "caption", marker }),
          ]
    const cards = cardColumns(kit, {
      name: "Finalists",
      keys: keysOf(entries.map(({ name }) => name)),
      gutter: kit.number("{layout.region.vendorShortlist.gutterShare}"),
      joined: false,
      rows: [
        ...(entries.some(({ logo }) => logo !== "")
          ? [
              row("Logo", ({ name, logo }) =>
                logo === "" ? [] : [kit.part("logo", { name: "Logo", company: name, picture: logo })],
              ),
            ]
          : []),
        row("Name", ({ name }) => [kit.part("header", { name: "Vendor", text: name, size: "small" })]),
        {
          ...row("Score", ({ score }) =>
            score === null
              ? []
              : [
                  rowFrame(
                    "Assessment",
                    { sizing: { w: "fill", h: "hug" }, gap: "{gap.related}", align: "center-left" },
                    [
                      kit.part("rating", { name: "Rating", level: score, size: "small" }),
                      kit.part("label", {
                        name: "Score",
                        text: `${String(score)} / ${String(ratingLevels)}`,
                        size: "small",
                      }),
                    ],
                  ),
                ],
          ),
          close: true,
        },
        ...(entries.some(({ strengths }) => strengths.length > 0)
          ? [row("Strengths", ({ strengths }) => evidence("Strengths", strengths, "positive"))]
          : []),
        ...(entries.some(({ concerns }) => concerns.length > 0)
          ? [row("Concerns", ({ concerns }) => evidence("Concerns", concerns, "caution"))]
          : []),
        ...(entries.some(({ status }) => status !== "")
          ? [
              row("Result", ({ status }) =>
                status === "" ? [] : [kit.part("tag", { name: "Result", text: status, appearance: "label" })],
              ),
            ]
          : []),
      ],
    })
    return columnFrame(
      "Vendor shortlist",
      {
        box: originBox("{layout.region.vendorShortlist.w}", "{layout.region.vendorShortlist.h}"),
        sizing: { w: "fixed", h: "hug" },
        gap: "{gap.group}",
      },
      [chartHeader({ title, subtitle }, kit), { ...cards, props: { ...cards.props, sizing: { w: "fill", h: "hug" } } }],
    )
  },
})
