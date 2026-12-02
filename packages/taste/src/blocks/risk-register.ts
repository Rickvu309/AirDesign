import { BlockPropertyError, type Emphasis, type Item, items, keysOf, counts } from "../block-props.js"
import type { Child, LayoutFrame } from "../block-tree.js"
import type { Kit } from "../parts/define-part.js"
import { defineBlock } from "./define-block.js"
import { gridOf, ruledRows, stacked, underRule } from "./table.js"

type Risk = Item<"risk" | "rating" | "owner" | "response">

const riskRules = counts({ fewest: 2, most: 8 })
const ratings: Readonly<Record<string, Emphasis>> = { High: "emphasised", Medium: "default", Low: "muted" }
const levels = Object.keys(ratings)
const heads = ["Risk", "Rating", "Owner", "Response"] as const
const [riskHead, ratingHead, ownerHead, responseHead] = heads
type Head = (typeof heads)[number]
const gutter = "{space.200}"
const band = "{space.150}"
const notRated = "Not yet rated"
const noOwner = "Owner to be agreed"
const noResponse = "Response to be agreed"
const bodyBox = { x: 0, y: 0, w: "{layout.region.body.w}", h: 0, rotation: 0, flipH: false, flipV: false } as const

const advice = "Keep the risks that need action now and move the rest to a backup register, highest rating first."

function levelOf(risk: Risk): string {
  const said = risk.rating.trim()
  if (said === "") return ""
  const level = levels.find((each) => each.toLowerCase() === said.toLowerCase())
  if (level === undefined)
    throw new BlockPropertyError(
      "risks",
      `risk-register: rate ${JSON.stringify(risk.risk)} High, Medium or Low, or leave it empty while it is not yet rated, not ${JSON.stringify(said)}.`,
    )
  return level
}

function holder(head: Head, kind: "head" | "body", children: readonly Child[]): LayoutFrame {
  return {
    type: "frame",
    name: head,
    props: {
      cell: { row: 0, col: heads.indexOf(head) },
      sizing: { w: "fill", h: "fill" },
      layout: {
        mode: "column",
        gap: 0,
        padding: { t: kind === "head" ? 0 : band, r: head === responseHead ? 0 : gutter, b: band, l: 0 },
        align: kind === "head" ? "bottom-left" : "top-left",
      },
    },
    children,
  }
}

const said = (kit: Kit, words: string, missing: string) =>
  words.trim() === ""
    ? kit.part("cell", { name: "Words", text: missing, emphasis: "muted" })
    : kit.part("cell", { name: "Words", text: words.trim() })

function registerFrame(risks: readonly (Risk & { readonly level: string })[], kit: Kit): LayoutFrame {
  const responseShare =
    1 -
    kit.number("{layout.region.riskRegister.riskShare}") -
    kit.number("{layout.region.riskRegister.ratingShare}") -
    kit.number("{layout.region.riskRegister.ownerShare}")
  const grid = gridOf(
    [
      { fr: "{layout.region.riskRegister.riskShare}" },
      { fr: "{layout.region.riskRegister.ratingShare}" },
      { fr: "{layout.region.riskRegister.ownerShare}" },
      { fr: responseShare },
    ],
    0,
    underRule,
  )
  return {
    type: "frame",
    name: "Risks",
    props: { box: bodyBox, sizing: { w: "fixed", h: "hug" }, layout: stacked },
    children: ruledRows(kit, {
      header: heads.map((head) => holder(head, "head", [kit.part("cell", { name: "Name", text: head, role: "head" })])),
      body: risks.map((risk) => [
        holder(riskHead, "body", [kit.part("label", { name: "Words", text: risk.risk, table: "body" })]),
        holder(ratingHead, "body", [
          risk.level === ""
            ? kit.part("cell", { name: "Words", text: notRated, emphasis: "muted" })
            : kit.part("status-mark", {
                name: "Level",
                treatment: "rating",
                label: risk.level,
                emphasis: ratings[risk.level],
              }),
        ]),
        holder(ownerHead, "body", [said(kit, risk.owner, noOwner)]),
        holder(responseHead, "body", [said(kit, risk.response, noResponse)]),
      ]),
      rowNames: keysOf(risks.map(({ risk }) => risk)).map((key) => `Risk: ${key}`),
      total: false,
      grid,
    }),
  }
}

export const riskRegister = defineBlock({
  name: "risk-register",
  need: "plan",
  purpose: "Show who acts on each risk and how.",
  guidance:
    'One risk per row, stated as an event with its cause and its consequence, such as "Supplier delays shelving, so two stores open late". Rate each High, Medium or Low, name one owner, a role or a team, and give the response as an action that avoids, reduces, shares or accepts the risk. The block orders the risks highest rating first and writes Not yet rated, Owner to be agreed or Response to be agreed where a field is empty. Eight risks is the most. To place risks by likelihood and impact use the two-by-two, and for the risks behind one decision use pros and cons.',
  layout: "grid",
  minimum: { w: "{sizing.riskRegister.minimum.w}" },
  props: {
    risks: items(
      ["risk", "rating", "owner", "response"],
      [
        {
          risk: "Supplier misses dates, so two stores open late",
          rating: "High",
          owner: "Operations",
          response: "Order shelving from a second supplier",
        },
        {
          risk: "Crews quit mid-training, so stores run short",
          rating: "Medium",
          owner: "People",
          response: "Pay a bonus to crews who finish training",
        },
        {
          risk: "The app fails at launch, so orders are lost",
          rating: "Medium",
          owner: "Technology",
          response: "Test the app in two stores for a month first",
        },
        {
          risk: "Sales miss target, so the board delays Benelux",
          rating: "Low",
          owner: "Finance",
          response: "Report sales weekly and agree a fallback in March",
        },
      ],
      { min: 1, max: 12 },
    ),
  },
  variants: [],
  build: ({ risks }, kit) => {
    if (risks.length < riskRules.fewest)
      throw new BlockPropertyError(
        "risks",
        "risk-register: give at least two risks. One risk with its response reads better as a statement.",
      )
    if (risks.length > riskRules.most)
      throw new BlockPropertyError("risks", `risk-register: show at most eight risks. ${advice}`)
    const rated = risks.map((risk) => ({ ...risk, level: levelOf(risk) }))
    const rank = (level: string) => (level === "" ? levels.length : levels.indexOf(level))
    return registerFrame(
      rated.toSorted((a, b) => rank(a.level) - rank(b.level)),
      kit,
    )
  },
  advice,
})
